"use client";

import {
  ChangeEvent,
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { barbers as demoBarbers, demoGallery } from "@/lib/demo-data";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { GalleryItem } from "@/lib/types";

type ProfileRow = {
  full_name: string;
};

type BarberRow = {
  id: string;
  profile_id: string;
  profiles: ProfileRow | ProfileRow[];
};

type BarberChoice = {
  id: string;
  name: string;
};

type GalleryRow = {
  id: string;
  barber_id: string;
  barber_name: string;
  caption: string;
  image_url: string;
  storage_path: string;
  created_at: string;
};

function mapGalleryRow(row: GalleryRow): GalleryItem {
  return {
    id: row.id,
    barberId: row.barber_id,
    barberName: row.barber_name,
    caption: row.caption,
    imageUrl: row.image_url,
    storagePath: row.storage_path,
    createdAt: row.created_at,
  };
}

function getProfile(row: BarberRow) {
  return Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
}

export function GalleryManager() {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [barbers, setBarbers] = useState<BarberChoice[]>([]);
  const [selectedBarberId, setSelectedBarberId] = useState("");
  const [role, setRole] = useState<"barber" | "owner" | "">("");
  const [caption, setCaption] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : ""), [file]);

  const loadGallery = useCallback(async () => {
    setLoading(true);
    setError("");

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      const demoChoices = demoBarbers.map((barber) => ({
        id: barber.id,
        name: barber.name,
      }));
      setRole("owner");
      setBarbers(demoChoices);
      setSelectedBarberId((current) => current || demoChoices[0]?.id || "");
      setItems(demoGallery);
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

    const { data: profile } = await supabase
      .from("profiles")
      .select("role, active")
      .eq("id", user.id)
      .single();

    if (
      !profile ||
      !profile.active ||
      !["barber", "owner"].includes(profile.role)
    ) {
      setError("Esta galeria é exclusiva para a equipe.");
      setLoading(false);
      return;
    }

    const currentRole = profile.role as "barber" | "owner";
    setRole(currentRole);

    let barberQuery = supabase
      .from("barbers")
      .select(
        `
          id,
          profile_id,
          profiles!inner (
            full_name
          )
        `,
      )
      .eq("active", true)
      .order("created_at", { ascending: true });

    if (currentRole === "barber") {
      barberQuery = barberQuery.eq("profile_id", user.id);
    }

    const { data: barberData, error: barberError } = await barberQuery;
    if (barberError) {
      setError("Não foi possível localizar o perfil profissional.");
      setLoading(false);
      return;
    }

    const choices = ((barberData ?? []) as unknown as BarberRow[]).map(
      (barber) => ({
        id: barber.id,
        name: getProfile(barber)?.full_name || "Profissional",
      }),
    );
    setBarbers(choices);
    setSelectedBarberId((current) =>
      choices.some((barber) => barber.id === current)
        ? current
        : choices[0]?.id || "",
    );

    let galleryQuery = supabase
      .from("gallery_items")
      .select(
        "id, barber_id, barber_name, caption, image_url, storage_path, created_at",
      )
      .order("created_at", { ascending: false });

    if (currentRole === "barber" && choices[0]) {
      galleryQuery = galleryQuery.eq("barber_id", choices[0].id);
    }

    const { data: galleryData, error: galleryError } = await galleryQuery;
    if (galleryError) {
      setError("Não foi possível carregar as fotos.");
    } else {
      setItems(
        ((galleryData ?? []) as GalleryRow[]).map((row) => mapGalleryRow(row)),
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void loadGallery(), 0);

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return () => window.clearTimeout(initialLoad);
    }

    const channel = supabase
      .channel("gallery-manager")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "gallery_items" },
        () => void loadGallery(),
      )
      .subscribe();

    return () => {
      window.clearTimeout(initialLoad);
      void supabase.removeChannel(channel);
    };
  }, [loadGallery]);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setError("");

    if (!selected) {
      setFile(null);
      return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(selected.type)) {
      setError("Escolha uma imagem JPG, PNG ou WEBP.");
      event.target.value = "";
      return;
    }

    if (selected.size > 5 * 1024 * 1024) {
      setError("A imagem deve ter no máximo 5 MB.");
      event.target.value = "";
      return;
    }

    setFile(selected);
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!file || !selectedBarberId || caption.trim().length < 2) {
      setError("Escolha uma foto, o profissional e escreva uma legenda.");
      return;
    }

    const selectedBarber = barbers.find(
      (barber) => barber.id === selectedBarberId,
    );
    if (!selectedBarber) return;

    setSaving(true);
    const supabase = getSupabaseBrowserClient();

    if (!supabase) {
      const demoImage = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
        reader.readAsDataURL(file);
      });
      setItems((current) => [
        {
          id: `demo-${Date.now()}`,
          barberId: selectedBarber.id,
          barberName: selectedBarber.name,
          caption: caption.trim(),
          imageUrl: demoImage,
          createdAt: new Date().toISOString(),
        },
        ...current,
      ]);
      setCaption("");
      setFile(null);
      setSaving(false);
      setToast("Foto adicionada no modo de demonstração.");
      return;
    }

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sua sessão terminou. Entre novamente.");

      const extension = file.name.split(".").pop()?.toLowerCase() || "webp";
      const storagePath = `${user.id}/${Date.now()}-${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage
        .from("gallery")
        .upload(storagePath, file, {
          cacheControl: "3600",
          contentType: file.type,
          upsert: false,
        });

      if (uploadError) throw new Error("Não foi possível enviar a imagem.");

      const { data: publicFile } = supabase.storage
        .from("gallery")
        .getPublicUrl(storagePath);

      const { error: insertError } = await supabase
        .from("gallery_items")
        .insert({
          barber_id: selectedBarber.id,
          barber_name: selectedBarber.name,
          caption: caption.trim(),
          image_url: publicFile.publicUrl,
          storage_path: storagePath,
          visible: true,
        });

      if (insertError) {
        await supabase.storage.from("gallery").remove([storagePath]);
        throw new Error("Não foi possível publicar a foto.");
      }

      setCaption("");
      setFile(null);
      setToast("Foto publicada na galeria.");
      await loadGallery();
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Não foi possível publicar a foto.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeItem(item: GalleryItem) {
    if (!window.confirm("Remover esta foto da galeria?")) return;

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setItems((current) =>
        current.filter((currentItem) => currentItem.id !== item.id),
      );
      return;
    }

    setSaving(true);
    setError("");

    const { error: deleteError } = await supabase
      .from("gallery_items")
      .delete()
      .eq("id", item.id);

    if (deleteError) {
      setError("Não foi possível remover a publicação.");
      setSaving(false);
      return;
    }

    if (item.storagePath) {
      await supabase.storage.from("gallery").remove([item.storagePath]);
    }

    setItems((current) =>
      current.filter((currentItem) => currentItem.id !== item.id),
    );
    setSaving(false);
    setToast("Foto removida.");
  }

  return (
    <section className="dashboard-content gallery-manager">
      <header className="dashboard-header">
        <div>
          <p>Portfólio da equipe</p>
          <h1>Minha galeria</h1>
        </div>
        <span className="restricted-badge">
          {role === "owner" ? "Acesso do proprietário" : "Somente suas fotos"}
        </span>
      </header>

      {error && (
        <p className="panel-message panel-message--error" role="alert">
          {error}
        </p>
      )}

      <div className="gallery-manager__layout">
        <form className="gallery-upload" onSubmit={publish}>
          <div>
            <p className="eyebrow eyebrow--dark">
              <span /> Nova publicação
            </p>
            <h2>Adicionar trabalho</h2>
            <p>A foto ficará visível na página inicial da barbearia.</p>
          </div>

          <label
            className={`upload-dropzone ${preview ? "has-preview" : ""}`}
          >
            {preview ? (
              <img src={preview} alt="Prévia da imagem selecionada" />
            ) : (
              <>
                <strong>+</strong>
                <span>Escolher imagem</span>
                <small>JPG, PNG ou WEBP · até 5 MB</small>
              </>
            )}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={selectFile}
            />
          </label>

          {role === "owner" && (
            <label className="field">
              <span>Profissional *</span>
              <select
                value={selectedBarberId}
                onChange={(event) => setSelectedBarberId(event.target.value)}
                required
              >
                <option value="">Selecione</option>
                {barbers.map((barber) => (
                  <option value={barber.id} key={barber.id}>
                    {barber.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="field">
            <span>Legenda *</span>
            <input
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              maxLength={120}
              placeholder="Ex.: Degradê baixo com acabamento"
              required
            />
          </label>

          <button
            className="button button--dark button--full"
            type="submit"
            disabled={saving || loading || barbers.length === 0}
          >
            {saving ? "Publicando..." : "Publicar na galeria"}
          </button>
        </form>

        <div className="gallery-admin-list">
          <div className="card-heading">
            <div>
              <p>Publicações</p>
              <h2>Trabalhos recentes</h2>
            </div>
            <span>{items.length} fotos</span>
          </div>

          {loading ? (
            <div className="panel-state">Carregando galeria...</div>
          ) : items.length === 0 ? (
            <div className="panel-state">
              Nenhuma foto publicada por enquanto.
            </div>
          ) : (
            <div className="gallery-admin-grid">
              {items.map((item) => (
                <article key={item.id}>
                  <img src={item.imageUrl} alt={item.caption} />
                  <div>
                    <strong>{item.caption}</strong>
                    <small>{item.barberName}</small>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remover ${item.caption}`}
                    disabled={saving}
                    onClick={() => void removeItem(item)}
                  >
                    ×
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </section>
  );
}
