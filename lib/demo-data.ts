import type { Appointment, Barber, GalleryItem, Service } from "./types";

export const barbers: Barber[] = [
  {
    id: "nando",
    name: "Nando Barber Shop",
    specialty: "Cortes masculinos, barba e luzes",
    bio: "Especialista em cortes modernos, degradê, barba e transformação visual.",
    image: "/imagens/degrade.jpg",
    rating: 5,
    available: true,
    nextSlot: "09:00",
  },
];

export const services: Service[] = [
  {
    id: "corte-social",
    name: "Corte Social",
    description: "Corte clássico e elegante.",
    duration: 40,
    price: 40,
    image: "/imagens/corte social.jpg",
  },
  {
    id: "corte-americano",
    name: "Corte Americano",
    description: "Estilo moderno com acabamento impecável.",
    duration: 45,
    price: 45,
    image: "/imagens/corte americano.jpg",
  },
  {
    id: "degrade",
    name: "Degradê",
    description: "Fade profissional com acabamento na navalha.",
    duration: 45,
    price: 45,
    image: "/imagens/degrade.jpg",
  },
  {
    id: "barba",
    name: "Barba",
    description: "Desenho, alinhamento e toalha quente.",
    duration: 30,
    price: 25,
    image: "/imagens/barba.jpg",
  },
  {
    id: "corte-com-luzes",
    name: "Corte com Luzes",
    description: "Transformação completa com luzes.",
    duration: 120,
    price: 150,
    image: "/imagens/corte com luzes.jpg",
  },
  {
    id: "corte-barba",
    name: "Corte + Barba",
    description: "Corte completo com barba.",
    duration: 70,
    price: 60,
  },
  {
    id: "combo-premium",
    name: "Corte + Barba + Sobrancelha",
    description: "Pacote premium completo.",
    duration: 80,
    price: 70,
  },
  {
    id: "corte-tradicional",
    name: "Corte Tradicional",
    description: "Corte tradicional masculino.",
    duration: 40,
    price: 40,
  },
  {
    id: "corte-infantil",
    name: "Corte Infantil",
    description: "Corte infantil personalizado.",
    duration: 35,
    price: 35,
  },
  {
    id: "acabamento",
    name: "Acabamento",
    description: "Pezinho, contorno e navalha.",
    duration: 20,
    price: 20,
  },
  {
    id: "pigmentacao",
    name: "Pigmentação",
    description: "Pigmentação da barba ou cabelo.",
    duration: 30,
    price: 40,
  },
  {
    id: "hidratacao",
    name: "Hidratação",
    description: "Tratamento capilar.",
    duration: 30,
    price: 35,
  },
];

export const demoGallery: GalleryItem[] = [
  {
    id: "gallery-01",
    barberId: "nando",
    barberName: "Nando Barber Shop",
    caption: "Degradê baixo com acabamento na navalha",
    imageUrl: "/imagens/degrade.jpg",
    createdAt: "2026-07-22T13:00:00-03:00",
  },
  {
    id: "gallery-02",
    barberId: "nando",
    barberName: "Nando Barber Shop",
    caption: "Barba desenhada e alinhamento completo",
    imageUrl: "/imagens/barba.jpg",
    createdAt: "2026-07-21T16:30:00-03:00",
  },
  {
    id: "gallery-03",
    barberId: "nando",
    barberName: "Nando Barber Shop",
    caption: "Corte social moderno",
    imageUrl: "/imagens/corte social.jpg",
    createdAt: "2026-07-20T11:15:00-03:00",
  },
  {
    id: "gallery-04",
    barberId: "nando",
    barberName: "Nando Barber Shop",
    caption: "Corte americano com acabamento",
    imageUrl: "/imagens/corte americano.jpg",
    createdAt: "2026-07-19T14:10:00-03:00",
  },
  {
    id: "gallery-05",
    barberId: "nando",
    barberName: "Nando Barber Shop",
    caption: "Corte com luzes",
    imageUrl: "/imagens/corte com luzes.jpg",
    createdAt: "2026-07-18T17:45:00-03:00",
  },
];

const at = (hours: number, minutes: number) =>
  `2026-07-22T${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:00-03:00`;

export const demoAppointments: Appointment[] = [
  {
    id: "apt-01",
    customerName: "Lucas Andrade",
    customerPhone: "(21) 99981-2040",
    barberId: "nando",
    barberName: "Nando Barber Shop",
    serviceId: "corte-barba",
    serviceName: "Corte + Barba",
    startsAt: at(10, 30),
    status: "confirmed",
    paymentStatus: "paid",
    price: 60,
  },
  {
    id: "apt-02",
    customerName: "Bruno Costa",
    customerPhone: "(21) 98822-7160",
    barberId: "nando",
    barberName: "Nando Barber Shop",
    serviceId: "corte-americano",
    serviceName: "Corte Americano",
    startsAt: at(11, 30),
    status: "confirmed",
    paymentStatus: "pending",
    price: 45,
  },
  {
    id: "apt-03",
    customerName: "Caio Ribeiro",
    customerPhone: "(21) 99740-1134",
    barberId: "nando",
    barberName: "Nando Barber Shop",
    serviceId: "barba",
    serviceName: "Barba",
    startsAt: at(14, 0),
    status: "pending",
    paymentStatus: "pending",
    price: 25,
  },
  {
    id: "apt-04",
    customerName: "Mateus Silva",
    customerPhone: "(21) 99112-8302",
    barberId: "nando",
    barberName: "Nando Barber Shop",
    serviceId: "degrade",
    serviceName: "Degradê",
    startsAt: at(16, 0),
    status: "confirmed",
    paymentStatus: "paid",
    price: 45,
  },
];

export function createDemoAppointments(reference = new Date()) {
  return demoAppointments.map((appointment) => {
    const original = new Date(appointment.startsAt);

    const startsAt = new Date(
      reference.getFullYear(),
      reference.getMonth(),
      reference.getDate(),
      original.getHours(),
      original.getMinutes(),
      0,
      0,
    );

    return {
      ...appointment,
      startsAt: startsAt.toISOString(),
    };
  });
}

export const revenueByDay = [
  { label: "Seg", value: 180 },
  { label: "Ter", value: 265 },
  { label: "Qua", value: 210 },
  { label: "Qui", value: 330 },
  { label: "Sex", value: 390 },
  { label: "Sáb", value: 470 },
  { label: "Dom", value: 120 },
];

export const timeSlots = [
  "09:00",
  "09:40",
  "10:30",
  "11:20",
  "13:30",
  "14:20",
  "15:10",
  "16:00",
  "17:10",
  "18:00",
];