"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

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

type GalleryCategory =
  | "Todos"
  | "Degradê"
  | "Social"
  | "Barba"
  | "Luzes"
  | "Outros";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;

const categories: GalleryCategory[] = [
  "Todos",
  "Degradê",
  "Social",
  "Barba",
  "Luzes",
  "Outros",
];

function getGalleryImageUrl(row: GalleryRow) {
  const imageUrl = row.image_url?.trim();

  if (imageUrl) {
    return imageUrl;
  }

  const storagePath = row.storage_path?.trim();

  if (!storagePath || !SUPABASE_URL) {
    return "/imagens/sem-foto.jpg";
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
    barberName: row.barber_name || "Nando",
    caption: row.caption || "Trabalho realizado",
    imageUrl: getGalleryImageUrl(row),
    storagePath: row.storage_path ?? "",
    createdAt: row.created_at,
  };
}

function getCategory(caption: string): GalleryCategory {
  const normalizedCaption = caption
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  if (
    normalizedCaption.includes("degrade") ||
    normalizedCaption.includes("fade") ||
    normalizedCaption.includes("navalhado")
  ) {
    return "Degradê";
  }

  if (
    normalizedCaption.includes("social") ||
    normalizedCaption.includes("classico") ||
    normalizedCaption.includes("clássico")
  ) {
    return "Social";
  }

  if (
    normalizedCaption.includes("barba") ||
    normalizedCaption.includes("bigode")
  ) {
    return "Barba";
  }

  if (
    normalizedCaption.includes("luzes") ||
    normalizedCaption.includes("platinado") ||
    normalizedCaption.includes("nevou")
  ) {
    return "Luzes";
  }

  return "Outros";
}

export function PublicGallery() {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] =
    useState<GalleryCategory>("Todos");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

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
      .limit(20);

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
    void loadGallery();

    const supabase = getSupabaseBrowserClient();

    if (!supabase) {
      return;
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
      void supabase.removeChannel(channel);
    };
  }, [loadGallery]);

  const filteredItems = useMemo(() => {
    if (selectedCategory === "Todos") {
      return items;
    }

    return items.filter(
      (item) => getCategory(item.caption) === selectedCategory,
    );
  }, [items, selectedCategory]);

  const availableCategories = useMemo(() => {
    const itemCategories = new Set(
      items.map((item) => getCategory(item.caption)),
    );

    return categories.filter(
      (category) =>
        category === "Todos" || itemCategories.has(category),
    );
  }, [items]);

  const selectedItem =
    selectedIndex !== null ? filteredItems[selectedIndex] : null;

  const closeLightbox = useCallback(() => {
    setSelectedIndex(null);
  }, []);

  const showPrevious = useCallback(() => {
    setSelectedIndex((currentIndex) => {
      if (currentIndex === null || filteredItems.length === 0) {
        return null;
      }

      return currentIndex === 0
        ? filteredItems.length - 1
        : currentIndex - 1;
    });
  }, [filteredItems.length]);

  const showNext = useCallback(() => {
    setSelectedIndex((currentIndex) => {
      if (currentIndex === null || filteredItems.length === 0) {
        return null;
      }

      return currentIndex === filteredItems.length - 1
        ? 0
        : currentIndex + 1;
    });
  }, [filteredItems.length]);

  useEffect(() => {
    if (selectedIndex === null) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeLightbox();
      }

      if (event.key === "ArrowLeft") {
        showPrevious();
      }

      if (event.key === "ArrowRight") {
        showNext();
      }
    }

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    selectedIndex,
    closeLightbox,
    showPrevious,
    showNext,
  ]);

  useEffect(() => {
    setSelectedIndex(null);
  }, [selectedCategory]);

  if (loading) {
    return (
      <div className="gallery-loading">
        <span className="gallery-loading__spinner" />

        <p>Carregando trabalhos...</p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="gallery-empty">
        <h3>Nenhum trabalho publicado</h3>

        <p>
          Os próximos trabalhos realizados aparecerão aqui.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="gallery-filters">
        {availableCategories.map((category) => (
          <button
            key={category}
            type="button"
            className={
              selectedCategory === category
                ? "gallery-filter gallery-filter--active"
                : "gallery-filter"
            }
            onClick={() => setSelectedCategory(category)}
          >
            {category}
          </button>
        ))}
      </div>

      {filteredItems.length === 0 ? (
        <div className="gallery-empty">
          <h3>Nenhuma foto nesta categoria</h3>

          <p>
            Selecione outra categoria para visualizar os trabalhos.
          </p>
        </div>
      ) : (
        <div className="gallery-modern-grid">
          {filteredItems.map((item, index) => {
            const category = getCategory(item.caption);

            return (
              <article
                className="gallery-modern-card"
                key={item.id}
              >
                <button
                  type="button"
                  className="gallery-modern-card__button"
                  onClick={() => setSelectedIndex(index)}
                  aria-label={`Abrir imagem: ${item.caption}`}
                >
                  <img
                    src={item.imageUrl}
                    alt={item.caption}
                    loading="lazy"
                    onError={(event) => {
                      const image = event.currentTarget;

                      if (
                        !image.src.includes(
                          "/imagens/sem-foto.jpg",
                        )
                      ) {
                        image.src = "/imagens/sem-foto.jpg";
                      }
                    }}
                  />

                  <div className="gallery-modern-card__shade" />

                  <div className="gallery-modern-card__category">
                    {category}
                  </div>

                  <div className="gallery-modern-card__content">
                    <span>Trabalho realizado por</span>

                    <strong>{item.barberName}</strong>

                    <h3>{item.caption}</h3>

                    <div className="gallery-modern-card__view">
                      <span>Visualizar trabalho</span>
                      <span aria-hidden="true">↗</span>
                    </div>
                  </div>
                </button>
              </article>
            );
          })}
        </div>
      )}

      {selectedItem && selectedIndex !== null && (
        <div
          className="gallery-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`Imagem ampliada: ${selectedItem.caption}`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeLightbox();
            }
          }}
        >
          <button
            type="button"
            className="gallery-lightbox__close"
            onClick={closeLightbox}
            aria-label="Fechar imagem"
          >
            ×
          </button>

          {filteredItems.length > 1 && (
            <button
              type="button"
              className="gallery-lightbox__arrow gallery-lightbox__arrow--left"
              onClick={showPrevious}
              aria-label="Imagem anterior"
            >
              ‹
            </button>
          )}

          <div className="gallery-lightbox__content">
            <div className="gallery-lightbox__image">
              <img
                src={selectedItem.imageUrl}
                alt={selectedItem.caption}
                onError={(event) => {
                  const image = event.currentTarget;

                  if (
                    !image.src.includes("/imagens/sem-foto.jpg")
                  ) {
                    image.src = "/imagens/sem-foto.jpg";
                  }
                }}
              />
            </div>

            <div className="gallery-lightbox__info">
              <span>
                {getCategory(selectedItem.caption)}
              </span>

              <h2>{selectedItem.caption}</h2>

              <p>
                Trabalho realizado por{" "}
                <strong>{selectedItem.barberName}</strong>
              </p>

              <small>
                {selectedIndex + 1} de {filteredItems.length}
              </small>
            </div>
          </div>

          {filteredItems.length > 1 && (
            <button
              type="button"
              className="gallery-lightbox__arrow gallery-lightbox__arrow--right"
              onClick={showNext}
              aria-label="Próxima imagem"
            >
              ›
            </button>
          )}
        </div>
      )}
    </>
  );
}