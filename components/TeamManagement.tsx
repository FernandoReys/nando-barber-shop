"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { barbers as demoBarbers } from "@/lib/demo-data";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type ProfileRow = {
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  active: boolean;
};

type BarberRow = {
  id: string;
  specialty: string;
  rating: number | string;
  active: boolean;
  bookable: boolean;
  created_at: string;
  profiles: ProfileRow | ProfileRow[];
};

type TeamBarber = {
  id: string;
  name: string;
  phone: string;
  specialty: string;
  rating: number;
  active: boolean;
  bookable: boolean;
  image: string;
  appointments: number;
};

type BarberForm = {
  name: string;
  email: string;
  phone: string;
  specialty: string;
  temporaryPassword: string;
};

const emptyForm: BarberForm = {
  name: "",
  email: "",
  phone: "",
  specialty: "",
  temporaryPassword: "",
};

function getProfile(row: BarberRow) {
  return Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
}

export function TeamManagement() {
  const [team, setTeam] = useState<TeamBarber[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<BarberForm>(emptyForm);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const loadTeam = useCallback(async () => {
    setLoading(true);
    setError("");

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setTeam(
        demoBarbers.map((barber) => ({
          id: barber.id,
          name: barber.name,
          phone: "Não informado",
          specialty: barber.specialty,
          rating: barber.rating,
          active: barber.available,
          bookable: barber.available,
          image: barber.image,
          appointments: 0,
        })),
      );
      setLoading(false);
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Sua sessão terminou. Entre novamente.");
      setLoading(false);
      return;
    }

    const { data: currentProfile } = await supabase
      .from("profiles")
      .select("role, active")
      .eq("id", user.id)
      .single();

    if (
      !currentProfile ||
      currentProfile.role !== "owner" ||
      !currentProfile.active
    ) {
      setError("Somente o proprietário pode gerenciar a equipe.");
      setLoading(false);
      return;
    }

    const { data, error: teamError } = await supabase
      .from("barbers")
      .select(
        `
          id,
          specialty,
          rating,
          active,
          bookable,
          created_at,
          profiles!inner (
            full_name,
            phone,
            avatar_url,
            active
          )
        `,
      )
      .order("created_at", { ascending: true });

    if (teamError) {
      setError("Não foi possível carregar a equipe.");
      setLoading(false);
      return;
    }

    const rows = (data ?? []) as unknown as BarberRow[];
    const ids = rows.map((row) => row.id);
    const appointmentCount = new Map<string, number>();

    if (ids.length > 0) {
      const { data: appointments } = await supabase
        .from("appointments")
        .select("barber_id")
        .in("barber_id", ids)
        .neq("status", "canceled");

      for (const appointment of appointments ?? []) {
        const id = appointment.barber_id as string;
        appointmentCount.set(id, (appointmentCount.get(id) ?? 0) + 1);
      }
    }

    setTeam(
      rows.map((row) => {
        const profile = getProfile(row);
        return {
          id: row.id,
          name: profile?.full_name || "Profissional",
          phone: profile?.phone || "Não informado",
          specialty: row.specialty,
          rating: Number(row.rating),
          active: row.active && Boolean(profile?.active),
          bookable: row.bookable,
          image: profile?.avatar_url || "/images/barber-placeholder.webp",
          appointments: appointmentCount.get(row.id) ?? 0,
        };
      }),
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void loadTeam(), 0);
    return () => window.clearTimeout(initialLoad);
  }, [loadTeam]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function addBarber(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      const supabase = getSupabaseBrowserClient();
      const session = supabase
        ? (await supabase.auth.getSession()).data.session
        : null;

      const response = await fetch("/api/barbers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : {}),
        },
        body: JSON.stringify(form),
      });
      const data = (await response.json()) as {
        id?: string;
        error?: string;
        demo?: boolean;
      };

      if (!response.ok || !data.id) {
        throw new Error(data.error || "Não foi possível adicionar o barbeiro.");
      }

      if (data.demo) {
        setTeam((current) => [
          ...current,
          {
            id: data.id!,
            name: form.name,
            phone: form.phone,
            specialty: form.specialty,
            rating: 5,
            active: true,
            bookable: true,
            image: "/images/barber-placeholder.webp",
            appointments: 0,
          },
        ]);
      } else {
        await loadTeam();
      }

      setForm(emptyForm);
      setModalOpen(false);
      setToast("Barbeiro adicionado com sucesso.");
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Não foi possível adicionar o barbeiro.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeBarber(barber: TeamBarber) {
    const confirmed = window.confirm(
      `Remover ${barber.name} da equipe? O histórico de agendamentos será preservado.`,
    );
    if (!confirmed) return;

    setSaving(true);
    setError("");

    try {
      const supabase = getSupabaseBrowserClient();
      const session = supabase
        ? (await supabase.auth.getSession()).data.session
        : null;
      const response = await fetch(
        `/api/barbers?id=${encodeURIComponent(barber.id)}`,
        {
          method: "DELETE",
          headers: session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : {},
        },
      );
      const data = (await response.json()) as {
        removed?: boolean;
        error?: string;
      };

      if (!response.ok || !data.removed) {
        throw new Error(data.error || "Não foi possível remover o barbeiro.");
      }

      setTeam((current) =>
        current.filter((currentBarber) => currentBarber.id !== barber.id),
      );
      setToast("Barbeiro removido da agenda.");
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Não foi possível remover o barbeiro.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="dashboard-content team-management">
      <header className="dashboard-header">
        <div>
          <p>Administração</p>
          <h1>Equipe</h1>
        </div>
        <button
          className="button button--gold button--small"
          type="button"
          onClick={() => {
            setError("");
            setModalOpen(true);
          }}
        >
          + Adicionar barbeiro
        </button>
      </header>

      {error && (
        <p className="panel-message panel-message--error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <div className="dashboard-card panel-state">
          Carregando profissionais...
        </div>
      ) : team.length === 0 ? (
        <div className="dashboard-card panel-state">
          <strong>Nenhum barbeiro cadastrado.</strong>
          <span>Use o botão acima para montar a equipe.</span>
        </div>
      ) : (
        <div className="team-admin-grid">
          {team.map((barber) => (
            <article className="team-admin-card" key={barber.id}>
              <img src={barber.image} alt={`Foto de ${barber.name}`} />
              <div className="team-admin-card__body">
                <span className="active-label">
                  <i /> {barber.active ? "Ativo" : "Inativo"}
                </span>
                <h2>{barber.name}</h2>
                <p>{barber.specialty}</p>
                <dl>
                  <div>
                    <dt>Agendamentos</dt>
                    <dd>{barber.appointments}</dd>
                  </div>
                  <div>
                    <dt>Avaliação</dt>
                    <dd>★ {barber.rating.toFixed(1)}</dd>
                  </div>
                </dl>
                <div className="team-admin-card__actions">
                  <span>{barber.phone}</span>
                  <button
                    className="remove-barber"
                    type="button"
                    disabled={saving}
                    onClick={() => void removeBarber(barber)}
                  >
                    Remover
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {modalOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.currentTarget === event.target) setModalOpen(false);
          }}
        >
          <form className="team-modal" onSubmit={addBarber}>
            <button
              className="modal-close"
              type="button"
              aria-label="Fechar"
              onClick={() => setModalOpen(false)}
            >
              ×
            </button>
            <p className="eyebrow eyebrow--dark">
              <span /> Novo acesso
            </p>
            <h2>Adicionar barbeiro</h2>
            <p>
              O profissional receberá uma conta própria e aparecerá na tela de
              agendamento assim que for criado.
            </p>

            <div className="form-grid">
              <label className="field field--full">
                <span>Nome completo *</span>
                <input
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                  autoComplete="name"
                  required
                />
              </label>
              <label className="field">
                <span>E-mail de acesso *</span>
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) =>
                    setForm({ ...form, email: event.target.value })
                  }
                  autoComplete="email"
                  required
                />
              </label>
              <label className="field">
                <span>WhatsApp *</span>
                <input
                  value={form.phone}
                  onChange={(event) =>
                    setForm({ ...form, phone: event.target.value })
                  }
                  inputMode="tel"
                  autoComplete="tel"
                  required
                />
              </label>
              <label className="field field--full">
                <span>Especialidade *</span>
                <input
                  value={form.specialty}
                  onChange={(event) =>
                    setForm({ ...form, specialty: event.target.value })
                  }
                  placeholder="Ex.: Degradê e acabamento"
                  required
                />
              </label>
              <label className="field field--full">
                <span>Senha temporária *</span>
                <input
                  type="password"
                  value={form.temporaryPassword}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      temporaryPassword: event.target.value,
                    })
                  }
                  minLength={8}
                  autoComplete="new-password"
                  required
                />
              </label>
            </div>

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <div className="modal-actions">
              <button
                className="button button--outline-dark button--small"
                type="button"
                onClick={() => setModalOpen(false)}
              >
                Cancelar
              </button>
              <button
                className="button button--dark button--small"
                type="submit"
                disabled={saving}
              >
                {saving ? "Criando..." : "Criar acesso"}
              </button>
            </div>
          </form>
        </div>
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </section>
  );
}
