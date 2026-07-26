export type AppointmentStatus =
  | "pending"
  | "confirmed"
  | "completed"
  | "canceled";

export type PaymentStatus = "pending" | "paid" | "refunded";

export type Barber = {
  id: string;
  name: string;
  specialty: string;
  bio: string;
  image: string;
  rating: number;
  available: boolean;
  nextSlot: string;
};

export type GalleryItem = {
  id: string;
  barberId: string;
  barberName: string;
  caption: string;
  imageUrl: string;
  storagePath?: string;
  createdAt: string;
};

export type Service = {
  id: string;
  name: string;
  description: string;
  duration: number;
  price: number;
  image?: string;
};

export type Appointment = {
  id: string;
  customerName: string;
  customerPhone: string;
  barberId: string;
  barberName: string;
  serviceId: string;
  serviceName: string;
  startsAt: string;
  status: AppointmentStatus;
  paymentStatus: PaymentStatus;
  price: number;
};