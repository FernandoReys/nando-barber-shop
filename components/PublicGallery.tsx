"use client";

import { useCallback, useEffect, useState } from "react";
import { demoGallery } from "@/lib/demo-data";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { GalleryItem } from "@/lib/types";

type GalleryRow = {
  id: string;
  barber_id: string;
  barber_name: string;
  caption: string;
  image_url: string | null;
  storage_path: string | null;
  created_at: string;
};

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;

function getGalleryImageUrl(row: GalleryRow) {
  const imageUrl = row.image_url?.trim();

  if (imageUrl) {
    return imageUrl;
  }

  const storagePath = row.storage_path?.trim();

  if (!storagePath || !SUPABASE_URL) {
    return "/imagens/degrade.jpg";
  }

  const normalizedPath = storagePath
    .replace(/^\/+/, "")
    .replace(/^gallery\//, "");

  return `${SUPABASE_URL}/storage/v1/object/public/gallery/${normalizedPath}`;
}

function mapGalleryRow(row: GalleryRow): GalleryItem {
  return {
    id: row.id,
    barberId: row.barber_id,
    barberName: row.barber_name || "Nando Barber Shop",
    caption: row.caption,
    imageUrl: getGalleryImageUrl(row),
    storagePath: row.storage_path ?? "",
    createdAt: row.created_at,
  };
}

export function PublicGallery() {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadGallery = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();

    if (!supabase) {
      setItems(demoGallery);
      setLoading(false);
      return;
    }

    setLoading(true);

    const { data, error } = await supabase
      .from("gallery_items")
      .select(
        "id, barber_id, barber_name, caption, image_url, storage_path, created_at",
      )
      .eq("visible", true)
      .order("created_at", { ascending: false })
      .limit(6);

    if (error) {
      console.error("Erro ao carregar galeria:", error);
      setItems(demoGallery);
      setLoading(false);
      return;
    }

    const mappedItems = ((data ?? []) as GalleryRow[]).map(mapGalleryRow);

    setItems(mappedItems.length > 0 ? mappedItems : demoGallery);
    setLoading(false);
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => {
      void loadGallery();
    }, 0);

    const supabase = getSupabaseBrowserClient();

    if (!supabase) {
      return () => {
        window.clearTimeout(initialLoad);
      };
    }

    const channel = supabase
      .channel("public-gallery")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "gallery_items",
        },
        () => {
          void loadGallery();
        },
      )
      .subscribe();

    return () => {
      window.clearTimeout(initialLoad);
      void supabase.removeChannel(channel);
    };
  }, [loadGallery]);

  if (loading) {
    return (
      <p className="gallery-empty">
        Carregando trabalhos recentes...
      </p>
    );
  }

  if (items.length === 0) {
    return (
      <p className="gallery-empty">
        Os próximos trabalhos publicados pela equipe aparecerão aqui.
      </p>
    );
  }

  return (
    <div className="gallery-grid">
      {items.map((item) => (
        <article className="gallery-card" key={item.id}>
          <img
            src={item.imageUrl}
            alt={item.caption}
            loading="lazy"
            onError={(event) => {
              const image = event.currentTarget;

              if (!image.src.includes("/imagens/degrade.jpg")) {
                image.src = "/imagens/degrade.jpg";
              }
            }}
          />

          <div className="gallery-card__overlay">
            <span>{item.barberName}</span>
            <h3>{item.caption}</h3>
          </div>
        </article>
      ))}
    </div>
  );
}