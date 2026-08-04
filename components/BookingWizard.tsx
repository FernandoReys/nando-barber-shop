"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { formatCurrency } from "@/lib/format";

const DEPOSIT_AMOUNT_BRL = 10;

type Contact = {
  name: string;
  phone: string;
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

const monthFormatter = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
});

const selectedDateFormatter = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "2-digit",
  month: "long",
});

const weekDays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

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

function startOfDay(date: Date) {
  const normalized = new Date(date);
  normalized.setHours(0, 0, 0, 0);
  return normalized;
}

function addMonths(date: Date, amount: number) {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}


function getBusinessHours(date: Date) {
  const day = date.getDay();

  if (day === 1) {
    return null;
  }

  if (day === 0) {
    return { openingMinutes: 9 * 60, closingMinutes: 14 * 60 };
  }

  return { openingMinutes: 9 * 60, closingMinutes: 22 * 60 };
}

function findNextOpenDate(reference: Date) {
  const candidate = startOfDay(reference);

  while (!getBusinessHours(candidate)) {
    candidate.setDate(candidate.getDate() + 1);
  }

  return candidate;
}

function formatTime(totalMinutes: number) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function buildAvailableTimeSlots(
  isoDate: string,
  now: Date,
  serviceDuration = 30,
) {
  const selectedDate = new Date(`${isoDate}T12:00:00`);
  const businessHours = getBusinessHours(selectedDate);

  if (!businessHours) {
    return [];
  }

  const todayIso = toLocalIsoDate(now);
  const isToday = isoDate === todayIso;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const slots: string[] = [];

  for (
    let slotMinutes = businessHours.openingMinutes;
    slotMinutes + serviceDuration <= businessHours.closingMinutes;
    slotMinutes += 30
  ) {
    if (isToday && slotMinutes <= currentMinutes) {
      continue;
    }

    slots.push(formatTime(slotMinutes));
  }

  return slots;
}

function buildCalendarDays(month: Date) {
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
  const calendarStart = new Date(firstDay);
  calendarStart.setDate(firstDay.getDate() - firstDay.getDay());

  return Array.from({ length: 42 }, (_, index) => {
    const current = new Date(calendarStart);
    current.setDate(calendarStart.getDate() + index);
    current.setHours(12, 0, 0, 0);

    return {
      date: current,
      iso: toLocalIsoDate(current),
      day: current.getDate(),
      isCurrentMonth: current.getMonth() === month.getMonth(),
    };
  });
}

export function BookingWizard() {
  const today = useMemo(() => startOfDay(new Date()), []);
  const initialOpenDate = useMemo(() => findNextOpenDate(today), [today]);
  const [now, setNow] = useState(() => new Date());
  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(initialOpenDate.getFullYear(), initialOpenDate.getMonth(), 1),
  );
  const calendarDays = useMemo(
    () => buildCalendarDays(calendarMonth),
    [calendarMonth],
  );
  const [step, setStep] = useState(1);
  const [services, setServices] = useState<ServiceOption[]>([]);
  const [barbers, setBarbers] = useState<BarberOption[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState("");
  const [reloadOptions, setReloadOptions] = useState(0);
  const [serviceId, setServiceId] = useState("");
  const [barberId, setBarberId] = useState("");
  const [date, setDate] = useState(() => toLocalIsoDate(initialOpenDate));
  const [time, setTime] = useState("");
  const [contact, setContact] = useState<Contact>({
    name: "",
    phone: "",
  });
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [appointmentId, setAppointmentId] = useState("");
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentError, setPaymentError] = useState("");

  useEffect(() => {
    const updateClock = () => setNow(new Date());
    const timer = window.setInterval(updateClock, 30_000);

    return () => window.clearInterval(timer);
  }, []);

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
  const availableTimeSlots = useMemo(
    () =>
      buildAvailableTimeSlots(
        date,
        now,
        selectedService?.duration ?? 30,
      ),
    [date, now, selectedService?.duration],
  );

  useEffect(() => {
    if (time && !availableTimeSlots.includes(time)) {
      setTime("");
    }
  }, [availableTimeSlots, time]);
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

  function closeSuccessMessage() {
    window.location.assign("/");
  }

  async function payDeposit() {
    if (!appointmentId) {
      setPaymentError("O código do agendamento não foi encontrado.");
      return;
    }

    setPaymentLoading(true);
    setPaymentError("");

    try {
      const response = await fetch("/api/payments/create-preference", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          appointmentId,
        }),
      });

      const responseText = await response.text();

      let data: {
        checkoutUrl?: string;
        error?: string;
        details?: string;
      } = {};

      if (responseText) {
        try {
          data = JSON.parse(responseText) as typeof data;
        } catch {
          throw new Error(
            "O servidor retornou uma resposta inválida ao preparar o pagamento.",
          );
        }
      }

      if (!response.ok) {
        throw new Error(
          data.details ||
            data.error ||
            "Não foi possível preparar o pagamento do sinal.",
        );
      }

      if (!data.checkoutUrl) {
        throw new Error(
          "O Mercado Pago não retornou o link de pagamento.",
        );
      }

      window.location.assign(data.checkoutUrl);
    } catch (error) {
      setPaymentError(
        error instanceof Error
          ? error.message
          : "Não foi possível abrir o Mercado Pago.",
      );
    } finally {
      setPaymentLoading(false);
    }
  }

  if (success) {
    const servicePrice = selectedService?.price ?? 0;
    const remainingAmount = Math.max(
      0,
      servicePrice - DEPOSIT_AMOUNT_BRL,
    );

    return (
      <section className="booking-success">
        <span className="success-mark">✓</span>

        <p className="eyebrow eyebrow--dark">
          <span /> Horário reservado
        </p>

        <h1>Agendamento realizado!</h1>

        <p>
          Para garantir definitivamente o horário, realize agora o pagamento
          do sinal pelo Mercado Pago.
        </p>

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
            <strong>{formatCurrency(servicePrice)}</strong>
          </div>
        </div>

        <div className="success-message" role="status">
          <div className="success-status">
            <span aria-hidden="true">💳</span>

            <div>
              <strong>Pagamento do sinal</strong>
              <p>
                O pagamento é feito diretamente no ambiente seguro do Mercado
                Pago. Após a aprovação, o sinal ficará registrado no sistema.
              </p>
            </div>
          </div>

          <div className="deposit-summary">
            <div>
              <span>Sinal para garantir o horário</span>
              <strong>{formatCurrency(DEPOSIT_AMOUNT_BRL)}</strong>
            </div>

            <div>
              <span>Restante na barbearia</span>
              <strong>{formatCurrency(remainingAmount)}</strong>
            </div>
          </div>

          <p className="deposit-warning">
            O horário ficará aguardando o pagamento do sinal de{" "}
            <strong>R$ 10,00</strong>.
          </p>

          {paymentError && (
            <p className="payment-error" role="alert">
              {paymentError}
            </p>
          )}
        </div>

        <div className="success-actions">
          <button
            className="button button--gold"
            type="button"
            onClick={payDeposit}
            disabled={paymentLoading || !appointmentId}
          >
            {paymentLoading
              ? "Abrindo Mercado Pago..."
              : "Pagar sinal de R$ 10,00"}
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
    <>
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
              <div className="modern-calendar">
                <div className="modern-calendar__header">
                  <button
                    type="button"
                    className="modern-calendar__nav"
                    onClick={() =>
                      setCalendarMonth((current) => addMonths(current, -1))
                    }
                    disabled={
                      calendarMonth.getFullYear() === today.getFullYear() &&
                      calendarMonth.getMonth() === today.getMonth()
                    }
                    aria-label="Mês anterior"
                  >
                    ‹
                  </button>

                  <div>
                    <strong>
                      {monthFormatter.format(calendarMonth)}
                    </strong>
                    <small>Selecione o melhor dia para você</small>
                  </div>

                  <button
                    type="button"
                    className="modern-calendar__nav"
                    onClick={() =>
                      setCalendarMonth((current) => addMonths(current, 1))
                    }
                    aria-label="Próximo mês"
                  >
                    ›
                  </button>
                </div>

                <div className="modern-calendar__weekdays" aria-hidden="true">
                  {weekDays.map((weekDay) => (
                    <span key={weekDay}>{weekDay}</span>
                  ))}
                </div>

                <div className="modern-calendar__days">
                  {calendarDays.map((item) => {
                    const disabled =
                      startOfDay(item.date).getTime() < today.getTime() ||
                      !getBusinessHours(item.date);
                    const selected = date === item.iso;
                    const isToday = item.iso === toLocalIsoDate(today);

                    return (
                      <button
                        key={item.iso}
                        type="button"
                        className={[
                          "modern-calendar__day",
                          !item.isCurrentMonth ? "is-outside" : "",
                          selected ? "is-selected" : "",
                          isToday ? "is-today" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        disabled={disabled}
                        onClick={() => {
                          setDate(item.iso);
                          setTime("");
                        }}
                        aria-label={selectedDateFormatter.format(item.date)}
                        aria-pressed={selected}
                      >
                        <span>{item.day}</span>
                        {isToday && <small>Hoje</small>}
                        {item.date.getDay() === 1 && <small>Folga</small>}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="selected-date-banner">
                <span>Data selecionada</span>
                <strong>
                  {selectedDateFormatter.format(
                    new Date(`${date}T12:00:00`),
                  )}
                </strong>
              </div>

              <p className="slot-label">Horários disponíveis em tempo real</p>
              {availableTimeSlots.length > 0 ? (
                <div className="time-grid">
                  {availableTimeSlots.map((slot) => (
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
              ) : (
                <div className="booking-no-slots" role="status">
                  <strong>Nenhum horário disponível neste dia.</strong>
                  <span>Escolha outra data no calendário.</span>
                </div>
              )}
              <p className="booking-hours-note">
                Terça a sábado: 09h às 22h · Domingo: 09h às 14h · Segunda: folga
              </p>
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
                    placeholder="Seu nome completo"
                    autoComplete="name"
                    required
                  />
                </label>

                <label className="field field--full">
                  <span>WhatsApp *</span>
                  <input
                    value={contact.phone}
                    onChange={(event) =>
                      setContact({ ...contact, phone: event.target.value })
                    }
                    placeholder="(11) 99999-9999"
                    inputMode="tel"
                    autoComplete="tel"
                    maxLength={15}
                    required
                  />
                </label>
              </div>

              <div className="consent" role="note">
                <span aria-hidden="true">📲</span>
                <span>
                  Você receberá a confirmação e os lembretes do agendamento
                  diretamente pelo WhatsApp.
                </span>
              </div>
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
          Depois de criar o agendamento, você poderá pagar o sinal de{" "}
          <strong>R$ 10,00</strong> pelo Mercado Pago. O restante será pago na
          barbearia.
        </p>
      </aside>
      </div>

      <style jsx>{`
        .modern-calendar {
          margin-top: 1.25rem;
          padding: 1rem;
          border: 1px solid rgba(17, 17, 17, 0.12);
          border-radius: 22px;
          background: #ffffff;
          box-shadow: 0 18px 45px rgba(17, 17, 17, 0.07);
        }

        .modern-calendar__header {
          display: grid;
          grid-template-columns: 44px 1fr 44px;
          align-items: center;
          gap: 0.75rem;
          margin-bottom: 1rem;
        }

        .modern-calendar__header div {
          display: grid;
          gap: 0.2rem;
          text-align: center;
        }

        .modern-calendar__header strong {
          text-transform: capitalize;
          font-size: 1.05rem;
        }

        .modern-calendar__header small {
          color: #6b6b6b;
          font-size: 0.75rem;
        }

        .modern-calendar__nav {
          width: 44px;
          height: 44px;
          border: 1px solid rgba(17, 17, 17, 0.12);
          border-radius: 14px;
          background: #f7f4ed;
          color: #111111;
          font-size: 1.8rem;
          line-height: 1;
          cursor: pointer;
          transition: transform 160ms ease, background 160ms ease;
        }

        .modern-calendar__nav:hover:not(:disabled) {
          transform: translateY(-2px);
          background: #ead9af;
        }

        .modern-calendar__nav:disabled {
          opacity: 0.35;
          cursor: not-allowed;
        }

        .modern-calendar__weekdays,
        .modern-calendar__days {
          display: grid;
          grid-template-columns: repeat(7, minmax(0, 1fr));
          gap: 0.4rem;
        }

        .modern-calendar__weekdays {
          margin-bottom: 0.45rem;
        }

        .modern-calendar__weekdays span {
          padding: 0.35rem 0;
          color: #777;
          text-align: center;
          font-size: 0.72rem;
          font-weight: 700;
          text-transform: uppercase;
        }

        .modern-calendar__day {
          position: relative;
          min-height: 58px;
          display: grid;
          place-content: center;
          gap: 0.1rem;
          border: 1px solid transparent;
          border-radius: 14px;
          background: #f8f8f8;
          color: #171717;
          cursor: pointer;
          transition: transform 150ms ease, border-color 150ms ease,
            background 150ms ease;
        }

        .modern-calendar__day:hover:not(:disabled) {
          transform: translateY(-2px);
          border-color: #c89b3c;
          background: #fff9ec;
        }

        .modern-calendar__day.is-outside {
          opacity: 0.36;
        }

        .modern-calendar__day.is-today {
          border-color: rgba(200, 155, 60, 0.55);
        }

        .modern-calendar__day.is-selected {
          border-color: #171717;
          background: #171717;
          color: #ffffff;
          box-shadow: 0 8px 18px rgba(17, 17, 17, 0.2);
        }

        .modern-calendar__day:disabled {
          opacity: 0.25;
          cursor: not-allowed;
          text-decoration: line-through;
        }

        .modern-calendar__day span {
          font-size: 0.95rem;
          font-weight: 800;
        }

        .modern-calendar__day small {
          color: #a9791e;
          font-size: 0.55rem;
          font-weight: 800;
          text-transform: uppercase;
        }

        .modern-calendar__day.is-selected small {
          color: #e7c876;
        }

        .selected-date-banner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          margin: 1rem 0;
          padding: 0.85rem 1rem;
          border-radius: 15px;
          background: #f2ead7;
        }

        .selected-date-banner span {
          color: #6c5a35;
          font-size: 0.78rem;
        }

        .selected-date-banner strong {
          text-align: right;
          text-transform: capitalize;
          font-size: 0.88rem;
        }
        .success-message {
          display: grid;
          gap: 0.45rem;
          margin: 1.5rem 0;
          padding: 1rem 1.1rem;
          border: 1px solid rgba(7, 73, 57, 0.18);
          border-radius: 16px;
          background: rgba(7, 73, 57, 0.06);
          text-align: left;
        }

        .success-message strong {
          color: #074939;
          font-size: 0.95rem;
        }

        .success-message p {
          margin: 0;
          color: rgba(23, 23, 23, 0.72);
          line-height: 1.55;
        }

        .success-status {
          display: grid;
          grid-template-columns: auto 1fr;
          gap: 0.8rem;
          align-items: flex-start;
        }

        .success-status > span {
          display: grid;
          width: 42px;
          height: 42px;
          place-items: center;
          border-radius: 50%;
          background: rgba(200, 155, 60, 0.16);
          font-size: 1.15rem;
        }

        .success-status div {
          display: grid;
          gap: 0.35rem;
        }

        .deposit-summary {
          display: grid;
          gap: 0.7rem;
          margin-top: 0.9rem;
          padding: 0.95rem;
          border: 1px solid rgba(200, 155, 60, 0.35);
          border-radius: 14px;
          background: #fff9ea;
        }

        .deposit-summary div {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
        }

        .deposit-summary div + div {
          padding-top: 0.7rem;
          border-top: 1px solid rgba(108, 90, 53, 0.14);
        }

        .deposit-summary span {
          color: #6c5a35;
          font-size: 0.84rem;
        }

        .deposit-summary strong {
          color: #171717;
          white-space: nowrap;
        }

        .deposit-warning {
          margin-top: 0.85rem !important;
          padding-top: 0.85rem;
          border-top: 1px dashed rgba(7, 73, 57, 0.2);
          font-size: 0.84rem;
        }

        .payment-error {
          margin-top: 0.85rem !important;
          padding: 0.8rem;
          border: 1px solid rgba(163, 38, 38, 0.25);
          border-radius: 12px;
          color: #8e2020 !important;
          background: rgba(163, 38, 38, 0.07);
          font-weight: 700;
        }


        @media (max-width: 640px) {
          .modern-calendar {
            padding: 0.75rem;
            border-radius: 18px;
          }

          .modern-calendar__weekdays,
          .modern-calendar__days {
            gap: 0.24rem;
          }

          .modern-calendar__day {
            min-height: 46px;
            border-radius: 11px;
          }

          .modern-calendar__day span {
            font-size: 0.82rem;
          }

          .modern-calendar__day small {
            display: none;
          }

          .selected-date-banner {
            align-items: flex-start;
            flex-direction: column;
            gap: 0.25rem;
          }

          .selected-date-banner strong {
            text-align: left;
          }

          .success-status {
            grid-template-columns: 1fr;
          }

          .deposit-summary div {
            align-items: flex-start;
            flex-direction: column;
            gap: 0.25rem;
          }
        }

        .booking-no-slots {
          display: grid;
          gap: 0.35rem;
          padding: 1rem;
          border: 1px dashed rgba(23, 23, 23, 0.22);
          border-radius: 14px;
          text-align: center;
        }

        .booking-no-slots span,
        .booking-hours-note {
          color: rgba(23, 23, 23, 0.65);
          font-size: 0.88rem;
        }

        .booking-hours-note {
          margin-top: 0.9rem;
          line-height: 1.5;
        }
      `}</style>
    </>
  );
}