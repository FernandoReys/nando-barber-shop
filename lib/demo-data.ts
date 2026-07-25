import type { Appointment, Barber, GalleryItem, Service } from "./types";

export const barbers: Barber[] = [
  {
    id: "elgelio",
    name: "Elgélio",
    specialty: "Degradê e acabamento",
    bio: "Precisão no corte e uma experiência clássica do início ao fim.",
    image: "/images/barber-elgelio.webp",
    rating: 4.9,
    available: true,
    nextSlot: "10:30",
  },
  {
    id: "rafael",
    name: "Rafael",
    specialty: "Barba e visagismo",
    bio: "Barbas desenhadas para valorizar o formato do rosto e o seu estilo.",
    image: "/images/barber-rafael.webp",
    rating: 4.8,
    available: true,
    nextSlot: "11:00",
  },
  {
    id: "diego",
    name: "Diego",
    specialty: "Navalhado e freestyle",
    bio: "Técnica moderna com a atenção aos detalhes da barbearia tradicional.",
    image: "/images/barber-diego.webp",
    rating: 4.9,
    available: true,
    nextSlot: "13:30",
  },
];

export const services: Service[] = [
  {
    id: "corte",
    name: "Corte",
    description: "Consulta, corte e finalização",
    duration: 40,
    price: 45,
  },
  {
    id: "barba",
    name: "Barba",
    description: "Toalha quente, desenho e acabamento",
    duration: 30,
    price: 35,
  },
  {
    id: "combo",
    name: "Corte + barba",
    description: "Experiência completa Elgélio",
    duration: 70,
    price: 70,
  },
  {
    id: "pezinho",
    name: "Acabamento",
    description: "Contorno, pezinho e navalha",
    duration: 20,
    price: 25,
  },
];

export const demoGallery: GalleryItem[] = [
  {
    id: "gallery-01",
    barberId: "elgelio",
    barberName: "Elgélio",
    caption: "Degradê baixo com acabamento na navalha",
    imageUrl: "/images/barber-elgelio.webp",
    createdAt: "2026-07-22T13:00:00-03:00",
  },
  {
    id: "gallery-02",
    barberId: "rafael",
    barberName: "Rafael",
    caption: "Barba desenhada e alinhamento completo",
    imageUrl: "/images/barber-rafael.webp",
    createdAt: "2026-07-21T16:30:00-03:00",
  },
  {
    id: "gallery-03",
    barberId: "diego",
    barberName: "Diego",
    caption: "Corte social moderno com textura",
    imageUrl: "/images/barber-diego.webp",
    createdAt: "2026-07-20T11:15:00-03:00",
  },
  {
    id: "gallery-04",
    barberId: "rafael",
    barberName: "Rafael",
    caption: "Combo corte e barba clássico",
    imageUrl: "/images/barber-rafael.webp",
    createdAt: "2026-07-19T14:10:00-03:00",
  },
  {
    id: "gallery-05",
    barberId: "diego",
    barberName: "Diego",
    caption: "Degradê marcado com acabamento freestyle",
    imageUrl: "/images/barber-diego.webp",
    createdAt: "2026-07-18T17:45:00-03:00",
  },
  {
    id: "gallery-06",
    barberId: "elgelio",
    barberName: "Elgélio",
    caption: "Acabamento premium e contorno preciso",
    imageUrl: "/images/barber-elgelio.webp",
    createdAt: "2026-07-17T10:20:00-03:00",
  },
];

const at = (hours: number, minutes: number) =>
  `2026-07-22T${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:00-03:00`;

export const demoAppointments: Appointment[] = [
  {
    id: "apt-01",
    customerName: "Lucas Andrade",
    customerPhone: "(21) 99981-2040",
    barberId: "elgelio",
    barberName: "Elgélio",
    serviceId: "combo",
    serviceName: "Corte + barba",
    startsAt: at(10, 30),
    status: "confirmed",
    paymentStatus: "paid",
    price: 70,
  },
  {
    id: "apt-02",
    customerName: "Bruno Costa",
    customerPhone: "(21) 98822-7160",
    barberId: "elgelio",
    barberName: "Elgélio",
    serviceId: "corte",
    serviceName: "Corte",
    startsAt: at(11, 30),
    status: "confirmed",
    paymentStatus: "pending",
    price: 45,
  },
  {
    id: "apt-03",
    customerName: "Caio Ribeiro",
    customerPhone: "(21) 99740-1134",
    barberId: "elgelio",
    barberName: "Elgélio",
    serviceId: "barba",
    serviceName: "Barba",
    startsAt: at(14, 0),
    status: "pending",
    paymentStatus: "pending",
    price: 35,
  },
  {
    id: "apt-04",
    customerName: "Mateus Silva",
    customerPhone: "(21) 99112-8302",
    barberId: "elgelio",
    barberName: "Elgélio",
    serviceId: "combo",
    serviceName: "Corte + barba",
    startsAt: at(16, 0),
    status: "confirmed",
    paymentStatus: "paid",
    price: 70,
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
    return { ...appointment, startsAt: startsAt.toISOString() };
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
