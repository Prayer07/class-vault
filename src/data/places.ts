import type { Place } from "../types";

// ---------------------------------------------------------------
// 1. Set CAMPUS_CENTER to the middle of your school.
// 2. Replace the SAMPLE places below with real ones.
//    In Google Maps: right-click (or long-press) a spot, click the
//    coordinates at the top of the menu to copy them, then paste here
//    as lat, lng. Pin the building ENTRANCE, not the roof.
// ---------------------------------------------------------------

export const CAMPUS_CENTER = { lat: 6.5244, lng: 3.3792 }; // SAMPLE: replace

export const PLACES: Place[] = [
  {
    id: "main-gate",
    name: "Main Gate",
    category: "gate",
    lat: 6.5232, // SAMPLE: replace
    lng: 3.3779,
    description: "Main entrance. Most okada and keke drop you here.",
    aliases: ["front gate", "entrance"],
  },
  {
    id: "library",
    name: "University Library",
    category: "library",
    lat: 6.5247, // SAMPLE: replace
    lng: 3.3798,
    description: "Reading halls and e-library on the first floor.",
    aliases: ["lib", "e-library"],
  },
  {
    id: "lt2",
    name: "Lecture Theatre 2",
    category: "hall",
    lat: 6.5251, // SAMPLE: replace
    lng: 3.3787,
    description: "Beside the Faculty of Science building.",
    aliases: ["LT2", "LT 2", "lecture theater 2"],
  },
  {
    id: "admin-block",
    name: "Admin Block",
    category: "admin",
    lat: 6.5239, // SAMPLE: replace
    lng: 3.3805,
    description: "Registry, bursary and student affairs.",
    aliases: ["registry", "bursary", "senate building"],
  },
  {
    id: "cafeteria",
    name: "Student Cafeteria",
    category: "food",
    lat: 6.5256, // SAMPLE: replace
    lng: 3.3808,
    description: "Cheap meals between lectures.",
    aliases: ["cafe", "canteen", "buka"],
  },
  {
    id: "clinic",
    name: "Health Centre",
    category: "health",
    lat: 6.5236, // SAMPLE: replace
    lng: 3.3815,
    description: "Student clinic. Bring your ID card.",
    aliases: ["clinic", "sick bay", "medical centre"],
  },
];