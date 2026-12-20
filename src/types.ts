export type Category =
  | "faculty"
  | "hall"
  | "library"
  | "hostel"
  | "food"
  | "admin"
  | "health"
  | "gate"
  | "other";

export type Place = {
  id: string;
  name: string;
  category: Category;
  lat: number;
  lng: number;
  description?: string;
  photo?: string; // e.g. "/photos/library.webp" (file lives in public/photos)
  aliases?: string[]; // nicknames students use: "LT2", "Cafe", etc.
};

export const CATEGORIES: Record<Category, { label: string; color: string }> = {
  faculty: { label: "Faculties", color: "#3b5bdb" },
  hall: { label: "Lecture halls", color: "#7048e8" },
  library: { label: "Library", color: "#0c8599" },
  hostel: { label: "Hostels", color: "#e8590c" },
  food: { label: "Food", color: "#2f9e44" },
  admin: { label: "Admin", color: "#495057" },
  health: { label: "Health", color: "#e03131" },
  gate: { label: "Gates", color: "#c2255c" },
  other: { label: "Other", color: "#868e96" },
};

// A walkway is one path on campus, traced as points in order: [lat, lng].
// Where two walkways meet, use the same coordinate (or within ~8 m) and they join automatically.
export type Walkway = {
  name?: string; // shown in directions: "turn left onto Library Road"
  points: [number, number][];
};