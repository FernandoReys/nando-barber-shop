"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  createDemoAppointments,
  revenueByDay as demoRevenue,
} from "@/lib/demo-data";
import { formatCurrency } from "@/lib/format";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Appointment, AppointmentStatus } from "@/lib/types";

type ServiceRelation = {
  name: string;
};

type ProfileRelation = {
  full_name: string;
};

type BarberRelation = {
  profiles: ProfileRelation | ProfileRelation[];
};

type AppointmentRow = {
  id: string;
  customer_name: string;
  customer_phone: string;
  barber_id: string;
  service_id: string;
  starts_at: string;
  status: AppointmentStatus;
  payment_status: Appointment["paymentStatus"];
  total_price: number | string;
  services: ServiceRelation | ServiceRelation[];
  barbers: BarberRelation | BarberRelation[];
};

type DashboardProfile = {
  name: string;
  role: "barber" | "owner";
  avatar: string;
};

const fallbackAvatar = "/images/barber-placeholder.webp";

function firstRelation<T>(relation: T | T[] | null | undefined) {
  return Array.isArray(relation) ? relation[0] : relation;
}

function startOfDay(date: Date) {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

function addDays(date: Date, amount: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatShortDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(value));
}

function nextAppointmentDateLabel(value: string) {
  const appointmentDate = new Date(value);
  const today = startOfDay(new Date());
  const tomorrow = addDays(today, 1);
  const appointmentKey = localDateKey(appointmentDate);

  if (appointmentKey === localDateKey(today)) return "Hoje";
  if (appointmentKey === localDateKey(tomorrow)) return "Amanhã";

  return formatShortDate(value);
}

function statusLabel(status: AppointmentStatus) {
  return {
    pending: "Pendente",
    confirmed: "Confirmado",
    completed: "Concluído",
    canceled: "Cancelado",
  }[status];
}

function mapAppointment(row: AppointmentRow): Appointment {
  const service = firstRelation(row.services);
  const barber = firstRelation(row.barbers);
  const barberProfile = firstRelation(barber?.profiles);

  return {
    id: row.id,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    barberId: row.barber_id,
    barberName: barberProfile?.full_name || "Profissional",
    serviceId: row.service_id,
    serviceName: service?.name || "Serviço",
    startsAt: row.starts_at,
    status: row.status,
    paymentStatus: row.payment_status,
    price: Number(row.total_price),
  };
}

export function CollaboratorDashboard() {
  const router = useRouter();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [profile, setProfile] = useState<DashboardProfile>({
    name: "Equipe nando",
    role: "owner",
    avatar: fallbackAvatar,
  });
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const soundEnabledRef = useRef(false);
  const activeBarberIdRef = useRef("");

  const playNotificationSound = useCallback(() => {
    if (!soundEnabledRef.current) return;

    const audio = new Audio("/sounds/novo-agendamento.mp3");
    audio.volume = 0.8;
    audio.play().catch((playError) => {
      console.warn("O navegador bloqueou o som da notificação:", playError);
    });
  }, []);

  async function toggleNotificationSound() {
    const nextEnabled = !soundEnabledRef.current;

    if (nextEnabled) {
      try {
        const audio = new Audio("/sounds/novo-agendamento.mp3");
        audio.volume = 0.25;
        await audio.play();
        audio.pause();
        audio.currentTime = 0;
      } catch (playError) {
        console.warn("Não foi possível ativar o som:", playError);
        setToast("Não foi possível tocar o áudio. Verifique o arquivo em public/sounds.");
        return;
      }
    }

    soundEnabledRef.current = nextEnabled;
    setSoundEnabled(nextEnabled);
    setToast(nextEnabled ? "🔔 Notificações sonoras ativadas." : "🔕 Notificações sonoras desativadas.");
  }

  const loadDashboard = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();

    if (!supabase) {
      setAppointments(createDemoAppointments());
      setProfile({
        name: "nando",
        role: "owner",
        avatar: "/images/barber-elgelio.webp",
      });
      activeBarberIdRef.current = "";
      setDemoMode(true);
      setConnected(false);
      setLoading(false);
      return;
    }

    setDemoMode(false);
    setError("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.replace("/login");
      return;
    }

    const { data: profileData, error: profileError } = await supabase
      .from("profiles")
      .select("full_name, role, avatar_url, active")
      .eq("id", user.id)
      .single();

    if (
      profileError ||
      !profileData ||
      !profileData.active ||
      !["barber", "owner"].includes(profileData.role)
    ) {
      await supabase.auth.signOut();
      router.replace("/login");
      return;
    }

    const currentRole = profileData.role as "barber" | "owner";
    setProfile({
      name: profileData.full_name,
      role: currentRole,
      avatar: profileData.avatar_url || fallbackAvatar,
    });

    let barberId = "";
    if (currentRole === "barber") {
      const { data: barber } = await supabase
        .from("barbers")
        .select("id")
        .eq("profile_id", user.id)
        .eq("active", true)
        .single();
      barberId = barber?.id || "";

      if (!barberId) {
        setError("Seu perfil ainda não possui uma agenda ativa.");
        setAppointments([]);
        setLoading(false);
        return;
      }
    }

    activeBarberIdRef.current = barberId;

    const today = startOfDay(new Date());
    const rangeStart = addDays(today, -6);
    const rangeEnd = addDays(today, 15);

    let appointmentQuery = supabase
      .from("appointments")
      .select(
        `
          id,
          customer_name,
          customer_phone,
          barber_id,
          service_id,
          starts_at,
          status,
          payment_status,
          total_price,
          services (
            name
          ),
          barbers (
            profiles (
              full_name
            )
          )
        `,
      )
      .gte("starts_at", rangeStart.toISOString())
      .lt("starts_at", rangeEnd.toISOString())
      .order("starts_at", { ascending: true });

    if (barberId) appointmentQuery = appointmentQuery.eq("barber_id", barberId);

    const { data, error: appointmentsError } = await appointmentQuery;
    if (appointmentsError) {
      console.error(appointmentsError);
      setError("Não foi possível carregar a agenda.");
      setAppointments([]);
    } else {
      setAppointments(
        ((data ?? []) as unknown as AppointmentRow[]).map(mapAppointment),
      );
    }
    setLoading(false);
  }, [router]);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void loadDashboard(), 0);

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return () => window.clearTimeout(initialLoad);
    }

    const channel = supabase
      .channel("panel-appointments")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "appointments" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const newAppointment = payload.new as { barber_id?: string };
            const activeBarberId = activeBarberIdRef.current;
            const belongsToCurrentBarber =
              !activeBarberId || newAppointment.barber_id === activeBarberId;

            if (belongsToCurrentBarber) {
              playNotificationSound();
              setToast("🔔 Novo agendamento recebido!");
            }
          }

          void loadDashboard();
        },
      )
      .subscribe((status) => setConnected(status === "SUBSCRIBED"));

    return () => {
      window.clearTimeout(initialLoad);
      void supabase.removeChannel(channel);
    };
  }, [loadDashboard, playNotificationSound]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const dashboardData = useMemo(() => {
    const now = new Date();
    const todayKey = localDateKey(now);
    const activeToday = appointments.filter(
      (appointment) =>
        localDateKey(new Date(appointment.startsAt)) === todayKey &&
        appointment.status !== "canceled",
    );
    const upcomingAppointments = appointments
      .filter(
        (appointment) =>
          new Date(appointment.startsAt).getTime() >= now.getTime() &&
          appointment.status !== "canceled",
      )
      .sort(
        (first, second) =>
          new Date(first.startsAt).getTime() -
          new Date(second.startsAt).getTime(),
      );
    const nextAppointment = upcomingAppointments.find((appointment) =>
      ["pending", "confirmed"].includes(appointment.status),
    );
    const revenueToday = activeToday
      .filter((appointment) => appointment.paymentStatus === "paid")
      .reduce((total, appointment) => total + appointment.price, 0);
    const pendingToday = activeToday.filter(
      (appointment) => appointment.status === "pending",
    ).length;

    const chart = Array.from({ length: 7 }, (_, index) => {
      const date = addDays(startOfDay(now), index - 6);
      const key = localDateKey(date);
      const value = appointments
        .filter(
          (appointment) =>
            localDateKey(new Date(appointment.startsAt)) === key &&
            appointment.paymentStatus === "paid" &&
            appointment.status !== "canceled",
        )
        .reduce((total, appointment) => total + appointment.price, 0);
      const label = new Intl.DateTimeFormat("pt-BR", {
        weekday: "short",
      })
        .format(date)
        .replace(".", "");
      return {
        label: label.charAt(0).toUpperCase() + label.slice(1),
        value,
      };
    });

    return {
      activeToday,
      upcomingAppointments,
      nextAppointment,
      revenueToday,
      pendingToday,
      chart: demoMode ? demoRevenue : chart,
    };
  }, [appointments, demoMode]);

  const chartTotal = dashboardData.chart.reduce(
    (total, day) => total + day.value,
    0,
  );
  const chartMax = Math.max(
    1,
    ...dashboardData.chart.map((day) => day.value),
  );
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const todayLabel = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
  }).format(new Date());

  async function updateStatus(
    appointmentId: string,
    status: AppointmentStatus,
  ) {
    setError("");
    const supabase = getSupabaseBrowserClient();

    if (!supabase) {
      setAppointments((current) =>
        current.map((appointment) =>
          appointment.id === appointmentId
            ? { ...appointment, status }
            : appointment,
        ),
      );
      setToast(`Agendamento marcado como ${statusLabel(status).toLowerCase()}.`);
      return;
    }

    const { error: updateError } = await supabase
      .from("appointments")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", appointmentId);

    if (updateError) {
      setError("Não foi possível atualizar o agendamento.");
      return;
    }

    setAppointments((current) =>
      current.map((appointment) =>
        appointment.id === appointmentId
          ? { ...appointment, status }
          : appointment,
      ),
    );
    setToast(`Agendamento marcado como ${statusLabel(status).toLowerCase()}.`);
  }

  if (loading) {
    return (
      <section className="dashboard-content">
        <div className="dashboard-card panel-state">Carregando painel...</div>
      </section>
    );
  }

  return (
    <section className="dashboard-content">
      <header className="dashboard-header">
        <div>
          <p>{todayLabel}</p>
          <h1>
            {greeting}, {profile.name}.
          </h1>
        </div>
        <div className="dashboard-user">
          <span
            className={`connection-dot ${connected ? "is-live" : ""}`}
            title={connected ? "Atualização em tempo real ativa" : "Conectando"}
          />
          <div>
            <strong>{profile.name}</strong>
            <small>
              {profile.role === "owner"
                ? "Painel do proprietário"
                : "Painel do barbeiro"}
            </small>
          </div>
          <img src={profile.avatar} alt={`Foto de ${profile.name}`} />
        </div>
      </header>

      {error && (
        <p className="panel-message panel-message--error" role="alert">
          {error}
        </p>
      )}

      <div className="metric-grid">
        <article>
          <span>Agenda de hoje</span>
          <strong>{dashboardData.activeToday.length}</strong>
          <small>
            <i className="up">↑</i>{" "}
            {
              dashboardData.activeToday.filter(
                (appointment) => appointment.status === "confirmed",
              ).length
            }{" "}
            confirmados
          </small>
        </article>
        <article>
          <span>Faturamento hoje</span>
          <strong>{formatCurrency(dashboardData.revenueToday)}</strong>
          <small>
            <i className="up">↑</i>{" "}
            {
              dashboardData.activeToday.filter(
                (appointment) => appointment.paymentStatus === "paid",
              ).length
            }{" "}
            pagamentos recebidos
          </small>
        </article>
        <article>
          <span>Próximo horário</span>
          <strong>
            {dashboardData.nextAppointment
              ? formatTime(dashboardData.nextAppointment.startsAt)
              : "Livre"}
          </strong>
          <small>
            {dashboardData.nextAppointment?.customerName ||
              "Nenhum atendimento próximo"}
          </small>
        </article>
        <article>
          <span>Aguardando resposta</span>
          <strong>{dashboardData.pendingToday}</strong>
          <small>
            <i className={dashboardData.pendingToday ? "warn" : "up"}>•</i>{" "}
            {dashboardData.pendingToday ? "Requer atenção" : "Tudo certo"}
          </small>
        </article>
      </div>

      <div className="dashboard-grid">
        <article className="dashboard-card">
          <div className="card-heading">
            <div>
              <p>Desempenho</p>
              <h2>Faturamento</h2>
            </div>
            <select aria-label="Período do gráfico" defaultValue="week">
              <option value="week">Últimos 7 dias</option>
            </select>
          </div>
          <div className="chart-total">
            <strong>{formatCurrency(chartTotal)}</strong>
            <span>{demoMode ? "Modo demonstração" : "Pagamentos reais"}</span>
          </div>
          <div className="bar-chart">
            {dashboardData.chart.map((day) => (
              <div className="bar-chart__column" key={day.label}>
                <span>{formatCurrency(day.value)}</span>
                <div>
                  <i
                    style={{
                      height: `${Math.max(
                        day.value > 0 ? 9 : 0,
                        (day.value / chartMax) * 100,
                      )}%`,
                    }}
                  />
                </div>
                <small>{day.label}</small>
              </div>
            ))}
          </div>
        </article>

        <article className="dashboard-card next-card">
          <div className="card-heading">
            <div>
              <p>Em seguida</p>
              <h2>Próximo cliente</h2>
            </div>
            <span className="live-pill">
              <i /> Ao vivo
            </span>
          </div>

          {dashboardData.nextAppointment ? (
            <>
              <div className="next-time">
                <strong>
                  {formatTime(dashboardData.nextAppointment.startsAt)}
                </strong>
                <span>
                  {nextAppointmentDateLabel(
                    dashboardData.nextAppointment.startsAt,
                  )}
                </span>
              </div>
              <div className="next-client">
                <span>
                  {dashboardData.nextAppointment.customerName
                    .charAt(0)
                    .toUpperCase()}
                </span>
                <div>
                  <strong>
                    {dashboardData.nextAppointment.customerName}
                  </strong>
                  <small>
                    {dashboardData.nextAppointment.serviceName} ·{" "}
                    {dashboardData.nextAppointment.barberName}
                  </small>
                </div>
              </div>
              <a
                className="button button--whatsapp"
                href={`https://wa.me/${dashboardData.nextAppointment.customerPhone.replace(/\D/g, "")}`}
                target="_blank"
                rel="noreferrer"
              >
                Chamar no WhatsApp
              </a>
            </>
          ) : (
            <div className="empty-state">Nenhum atendimento próximo.</div>
          )}
        </article>
      </div>

      <article className="dashboard-card agenda-card" id="agenda">
        <div className="card-heading">
          <div>
            <p>Agenda ao vivo</p>
            <h2>Próximos agendamentos</h2>
          </div>
          <div className="agenda-heading-actions">
            <button
              type="button"
              className={soundEnabled ? "sound-toggle is-enabled" : "sound-toggle"}
              onClick={() => void toggleNotificationSound()}
              aria-pressed={soundEnabled}
              title={soundEnabled ? "Desativar som" : "Ativar som"}
            >
              {soundEnabled ? "🔔 Som ativado" : "🔕 Ativar som"}
            </button>
            <button type="button" onClick={() => void loadDashboard()}>
              Atualizar
            </button>
          </div>
        </div>

        {dashboardData.upcomingAppointments.length === 0 ? (
          <div className="empty-state dashboard-empty">
            Nenhum agendamento futuro.
          </div>
        ) : (
          <div className="appointment-list">
            {dashboardData.upcomingAppointments.map((appointment) => (
              <div className="appointment-row" key={appointment.id}>
                <time
                  className="appointment-date-time"
                  dateTime={appointment.startsAt}
                >
                  <small>{formatShortDate(appointment.startsAt)}</small>
                  <strong>{formatTime(appointment.startsAt)}</strong>
                </time>
                <span className="client-avatar">
                  {appointment.customerName.charAt(0).toUpperCase()}
                </span>
                <div className="appointment-client">
                  <strong>{appointment.customerName}</strong>
                  <small>{appointment.customerPhone}</small>
                </div>
                <div className="appointment-service">
                  <strong>{appointment.serviceName}</strong>
                  <small>{appointment.barberName}</small>
                </div>
                <span className={`status status--${appointment.status}`}>
                  {statusLabel(appointment.status)}
                </span>
                <div className="appointment-actions">
                  {appointment.status === "pending" && (
                    <button
                      className="confirm-action"
                      type="button"
                      onClick={() =>
                        void updateStatus(appointment.id, "confirmed")
                      }
                    >
                      Confirmar
                    </button>
                  )}
                  {appointment.status === "confirmed" && (
                    <button
                      className="confirm-action"
                      type="button"
                      onClick={() =>
                        void updateStatus(appointment.id, "completed")
                      }
                    >
                      Concluir
                    </button>
                  )}
                  {!["completed", "canceled"].includes(appointment.status) && (
                    <button
                      className="cancel-action"
                      type="button"
                      onClick={() =>
                        void updateStatus(appointment.id, "canceled")
                      }
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </article>


      <style jsx>{`
        .agenda-heading-actions {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 0.65rem;
          flex-wrap: wrap;
        }

        .sound-toggle {
          border: 1px solid rgba(7, 73, 57, 0.24);
          background: rgba(7, 73, 57, 0.06);
          color: #074939;
        }

        .sound-toggle.is-enabled {
          border-color: #074939;
          background: #074939;
          color: #ffffff;
        }

        @media (max-width: 640px) {
          .agenda-heading-actions {
            width: 100%;
            justify-content: flex-start;
          }

          .agenda-heading-actions button {
            flex: 1 1 auto;
          }
        }
        .appointment-date-time {
          display: grid;
          gap: 0.2rem;
          min-width: 64px;
        }

        .appointment-date-time small {
          color: rgba(23, 23, 23, 0.58);
          font-size: 0.68rem;
          font-weight: 700;
        }

        .appointment-date-time strong {
          font: inherit;
          font-weight: 800;
        }
      `}</style>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </section>
  );
}