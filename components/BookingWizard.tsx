"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { timeSlots } from "@/lib/demo-data";
import { formatCurrency } from "@/lib/format";
import { DEPOSIT_AMOUNT_BRL } from "@/lib/payment-constants";

type Contact = {
  name: string;
  phone: string;
  email: string;
};

type ServiceOption = {
  id: string;
  name: string;
  description: string;
  duration: number;
  price: number;
};

type BarberOption = {
  id: string;
  name: string;
  specialty: string;
  image: string | null;
};

type BookingOptionsResponse = {
  barbers?: BarberOption[];
  services?: ServiceOption[];
  error?: string;
};

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  weekday: "short",
  day: "2-digit",
  month: "short",
});

const fallbackAvatar =
  "data:image/svg+xml;charset=UTF-8," +
  encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
      <rect width="160" height="160" rx="80" fill="#171717"/>
      <circle cx="80" cy="61" r="28" fill="#c89b3c"/>
      <path d="M32 143c6-33 24-50 48-50s42 17 48 50" fill="#c89b3c"/>
    </svg>
  `);

function toLocalIsoDate(date: Date) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 10);
}

function buildDates() {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + index);

    return {
      iso: toLocalIsoDate(date),
      label: index === 0 ? "Hoje" : dateFormatter.format(date).replace(".", ""),
    };
  });
}

export function BookingWizard() {
  const dates = useMemo(() => buildDates(), []);
  const [step, setStep] = useState(1);
  const [services, setServices] = useState<ServiceOption[]>([]);
  const [barbers, setBarbers] = useState<BarberOption[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState("");
  const [reloadOptions, setReloadOptions] = useState(0);
  const [serviceId, setServiceId] = useState("");
  const [barberId, setBarberId] = useState("");
  const [date, setDate] = useState(dates[0].iso);
  const [time, setTime] = useState("");
  const [contact, setContact] = useState<Contact>({
    name: "",
    phone: "",
    email: "",
  });
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [appointmentId, setAppointmentId] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadBookingOptions() {
      setOptionsLoading(true);
      setOptionsError("");

      try {
        const response = await fetch("/api/booking-options", {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = (await response.json()) as BookingOptionsResponse;

        if (!response.ok) {
          throw new Error(data.error || "Não foi possível carregar os dados.");
        }

        const nextServices = data.services ?? [];
        const nextBarbers = data.barbers ?? [];

        setServices(nextServices);
        setBarbers(nextBarbers);
        setServiceId((current) =>
          nextServices.some((service) => service.id === current) ? current : "",
        );
        setBarberId((current) =>
          nextBarbers.some((barber) => barber.id === current) ? current : "",
        );
      } catch (error) {
        if (controller.signal.aborted) return;
        setOptionsError(
          error instanceof Error
            ? error.message
            : "Não foi possível carregar os dados.",
        );
      } finally {
        if (!controller.signal.aborted) setOptionsLoading(false);
      }
    }

    void loadBookingOptions();
    return () => controller.abort();
  }, [reloadOptions]);

  useEffect(() => {
    if (barbers.length === 0) return;

    const selected = new URLSearchParams(window.location.search).get("barbeiro");
    if (selected && barbers.some((barber) => barber.id === selected)) {
      const timer = window.setTimeout(() => setBarberId(selected), 0);
      return () => window.clearTimeout(timer);
    }
  }, [barbers]);

  const selectedService = services.find((service) => service.id === serviceId);
  const selectedBarber = barbers.find((barber) => barber.id === barberId);
  const canContinue =
    (step === 1 && Boolean(serviceId)) ||
    (step === 2 && Boolean(barberId)) ||
    (step === 3 && Boolean(date && time)) ||
    (step === 4 && Boolean(contact.name.trim() && contact.phone.trim()));

  async function finishBooking() {
    if (!selectedService || !selectedBarber) return;
    setLoading(true);
    const startsAt = new Date(`${date}T${time}:00-03:00`).toISOString();

    try {
      const response = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: contact.name.trim(),
          customerPhone: contact.phone.trim(),
          customerEmail: contact.email.trim(),
          barberId,
          serviceId,
          startsAt,
        }),
      });
      const data = (await response.json()) as { id?: string; error?: string };

      if (!response.ok) {
        throw new Error(data.error || "Não foi possível agendar.");
      }

      setAppointmentId(data.id || `ELG-${Date.now().toString().slice(-6)}`);
      setSuccess(true);
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "Não foi possível concluir o agendamento.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function payNow() {
    setLoading(true);

    try {
      const response = await fetch("/api/payments/create-preference", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId,
          email: contact.email,
        }),
      });
      const data = (await response.json()) as {
        checkoutUrl?: string;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || "Não foi possível preparar o pagamento.");
      }

      if (data.checkoutUrl) {
        window.location.assign(data.checkoutUrl);
      } else {
        alert(
          "Pagamento demonstrativo preparado. Adicione a chave do Mercado Pago para ativar o checkout.",
        );
      }
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "Não foi possível preparar o pagamento.",
      );
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <section className="booking-success">
        <span className="success-mark">✓</span>
        <p className="eyebrow eyebrow--dark">
          <span /> Horário reservado
        </p>
        <h1>Agendamento realizado!</h1>
        <p>Você receberá a confirmação e os lembretes no WhatsApp informado.</p>
        <div className="success-summary">
          <div>
            <span>Serviço</span>
            <strong>{selectedService?.name}</strong>
          </div>
          <div>
            <span>Profissional</span>
            <strong>{selectedBarber?.name}</strong>
          </div>
          <div>
            <span>Data e horário</span>
            <strong>
              {date.split("-").reverse().join("/")} às {time}
            </strong>
          </div>
          <div>
            <span>Total do serviço</span>
            <strong>{formatCurrency(selectedService?.price || 0)}</strong>
          </div>
        </div>
        <p className="summary-note">
          Para garantir seu horário, pedimos um sinal de{" "}
          <strong>{formatCurrency(DEPOSIT_AMOUNT_BRL)}</strong>, pago agora
          pelo Mercado Pago. O restante ({formatCurrency(
            Math.max((selectedService?.price || 0) - DEPOSIT_AMOUNT_BRL, 0),
          )}) é pago direto na barbearia, no dia do atendimento.
        </p>
        <div className="success-actions">
          <button
            className="button button--gold"
            type="button"
            onClick={payNow}
            disabled={loading}
          >
            {loading
              ? "Preparando..."
              : `Pagar sinal de ${formatCurrency(DEPOSIT_AMOUNT_BRL)}`}
          </button>
          <Link className="button button--outline-dark" href="/">
            Voltar ao início
          </Link>
        </div>
        <small>Código do agendamento: {appointmentId}</small>
      </section>
    );
  }

  return (
    <div className="booking-layout">
      <section className="booking-panel">
        <div className="booking-heading">
          <p className="eyebrow eyebrow--dark">
            <span /> Agendamento online
          </p>
          <h1>Reserve seu horário.</h1>
          <p>Leva menos de dois minutos.</p>
        </div>

        <ol className="stepper" aria-label="Etapas do agendamento">
          {["Serviço", "Profissional", "Horário", "Seus dados"].map(
            (label, index) => (
              <li
                className={step >= index + 1 ? "is-active" : ""}
                key={label}
              >
                <span>{index + 1}</span>
                <small>{label}</small>
              </li>
            ),
          )}
        </ol>

        <div className="booking-stage">
          {step === 1 && (
            <div>
              <h2>Qual serviço você deseja?</h2>
              <div className="choice-list">
                {optionsLoading && (
                  <p role="status">Carregando serviços...</p>
                )}

                {!optionsLoading && optionsError && (
                  <div role="alert">
                    <p>{optionsError}</p>
                    <button
                      className="button button--outline-dark"
                      type="button"
                      onClick={() => setReloadOptions((value) => value + 1)}
                    >
                      Tentar novamente
                    </button>
                  </div>
                )}

                {!optionsLoading &&
                  !optionsError &&
                  services.length === 0 && (
                    <p>Nenhum serviço está disponível no momento.</p>
                  )}

                {!optionsLoading &&
                  !optionsError &&
                  services.map((service) => (
                    <button
                      className={`choice-card ${
                        serviceId === service.id ? "is-selected" : ""
                      }`}
                      type="button"
                      key={service.id}
                      onClick={() => setServiceId(service.id)}
                    >
                      <span className="choice-card__check">✓</span>
                      <div>
                        <strong>{service.name}</strong>
                        <small>{service.description}</small>
                      </div>
                      <span>{service.duration} min</span>
                      <b>{formatCurrency(service.price)}</b>
                    </button>
                  ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <h2>Escolha seu barbeiro</h2>
              <div className="barber-choice-grid">
                {optionsLoading && (
                  <p role="status">Carregando profissionais...</p>
                )}

                {!optionsLoading && optionsError && (
                  <div role="alert">
                    <p>{optionsError}</p>
                    <button
                      className="button button--outline-dark"
                      type="button"
                      onClick={() => setReloadOptions((value) => value + 1)}
                    >
                      Tentar novamente
                    </button>
                  </div>
                )}

                {!optionsLoading &&
                  !optionsError &&
                  barbers.length === 0 && (
                    <p>Nenhum barbeiro está disponível no momento.</p>
                  )}

                {!optionsLoading &&
                  !optionsError &&
                  barbers.map((barber) => (
                    <button
                      className={`barber-choice ${
                        barberId === barber.id ? "is-selected" : ""
                      }`}
                      key={barber.id}
                      type="button"
                      onClick={() => setBarberId(barber.id)}
                    >
                      <img
                        src={barber.image || fallbackAvatar}
                        alt={`Foto de ${barber.name}`}
                      />
                      <strong>{barber.name}</strong>
                      <span>{barber.specialty}</span>
                      <small>
                        <i /> Disponível para agendamento
                      </small>
                    </button>
                  ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <h2>Escolha a data e o horário</h2>
              <div className="date-strip">
                {dates.map((item) => (
                  <button
                    className={date === item.iso ? "is-selected" : ""}
                    type="button"
                    key={item.iso}
                    onClick={() => {
                      setDate(item.iso);
                      setTime("");
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <p className="slot-label">Horários disponíveis</p>
              <div className="time-grid">
                {timeSlots.map((slot) => (
                  <button
                    className={time === slot ? "is-selected" : ""}
                    key={slot}
                    type="button"
                    onClick={() => setTime(slot)}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 4 && (
            <div>
              <h2>Como podemos falar com você?</h2>
              <div className="form-grid">
                <label className="field field--full">
                  <span>Nome completo *</span>
                  <input
                    value={contact.name}
                    onChange={(event) =>
                      setContact({ ...contact, name: event.target.value })
                    }
                    placeholder="Seu nome"
                  />
                </label>
                <label className="field">
                  <span>WhatsApp *</span>
                  <input
                    value={contact.phone}
                    onChange={(event) =>
                      setContact({ ...contact, phone: event.target.value })
                    }
                    placeholder="(21) 99999-9999"
                    inputMode="tel"
                  />
                </label>
                <label className="field">
                  <span>E-mail</span>
                  <input
                    value={contact.email}
                    onChange={(event) =>
                      setContact({ ...contact, email: event.target.value })
                    }
                    placeholder="voce@email.com"
                    inputMode="email"
                  />
                </label>
              </div>
              <label className="consent">
                <input type="checkbox" defaultChecked /> Quero receber a
                confirmação e lembretes no WhatsApp.
              </label>
            </div>
          )}
        </div>

        <div className="booking-navigation">
          <button
            className="button button--outline-dark"
            type="button"
            onClick={() => setStep((value) => Math.max(1, value - 1))}
            disabled={step === 1}
          >
            Voltar
          </button>
          {step < 4 ? (
            <button
              className="button button--dark"
              type="button"
              disabled={!canContinue}
              onClick={() => setStep((value) => value + 1)}
            >
              Continuar →
            </button>
          ) : (
            <button
              className="button button--dark"
              type="button"
              disabled={!canContinue || loading}
              onClick={finishBooking}
            >
              {loading ? "Confirmando..." : "Confirmar agendamento"}
            </button>
          )}
        </div>
      </section>

      <aside className="booking-summary">
        <p className="eyebrow">
          <span /> Seu agendamento
        </p>
        <h2>Resumo</h2>
        <div className="summary-barber">
          {selectedBarber ? (
            <img
              src={selectedBarber.image || fallbackAvatar}
              alt={`Foto de ${selectedBarber.name}`}
            />
          ) : (
            <span>✦</span>
          )}
          <div>
            <small>Profissional</small>
            <strong>
              {selectedBarber?.name || "Escolha um barbeiro"}
            </strong>
          </div>
        </div>
        <dl>
          <div>
            <dt>Serviço</dt>
            <dd>{selectedService?.name || "—"}</dd>
          </div>
          <div>
            <dt>Duração</dt>
            <dd>
              {selectedService ? `${selectedService.duration} min` : "—"}
            </dd>
          </div>
          <div>
            <dt>Data</dt>
            <dd>{date ? date.split("-").reverse().join("/") : "—"}</dd>
          </div>
          <div>
            <dt>Horário</dt>
            <dd>{time || "—"}</dd>
          </div>
        </dl>
        <div className="summary-total">
          <span>Total do serviço</span>
          <strong>{formatCurrency(selectedService?.price || 0)}</strong>
        </div>
        <p className="summary-note">
          Após confirmar, você paga um sinal de{" "}
          <strong>{formatCurrency(DEPOSIT_AMOUNT_BRL)}</strong> pelo Mercado
          Pago para garantir o horário. O restante é pago na barbearia.
        </p>
      </aside>
    </div>
  );
}
