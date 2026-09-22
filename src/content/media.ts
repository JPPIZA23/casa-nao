/**
 * Single source of truth for property media. Home, gallery and tour read
 * from here; `media.test.ts` verifies every path exists in /public.
 * Dimensions are the measured source sizes (see asset inventory).
 */

export type MediaCategory = "exterior" | "bedrooms" | "social" | "bathrooms" | "night";

export type ImageAsset = {
  id: string;
  src: string;
  width: number;
  height: number;
  alt: string;
  category: MediaCategory;
  roomId?: RoomId;
  /** CSS object-position for crops, e.g. "center 60%". */
  focal?: string;
};

export type VideoAsset = {
  id: string;
  src: string;
  width: number;
  height: number;
  /** Image id used as the still before playback. */
  posterId: ImageId;
  title: string;
};

const img = <const T extends string>(
  id: T,
  file: string,
  width: number,
  height: number,
  alt: string,
  category: MediaCategory,
  extra: Partial<ImageAsset> = {},
) => ({ id, src: `/images/${file}`, width, height, alt, category, ...extra }) satisfies ImageAsset;

export const images = {
  front: img("front", "FRONT.avif", 4000, 3000, "Fachada de dos pisos de CASA NAO con su piscina", "exterior"),
  outsideDay: img("outsideDay", "OUTSIDE_DAY.avif", 4000, 3000, "Terraza con comedor exterior, piscina y vista al mar", "exterior", { focal: "center 60%" }),
  entrance: img("entrance", "ENTRANCE.avif", 4000, 3000, "Vista aérea de la entrada y la cochera frente al mar", "exterior"),
  sideView: img("sideView", "SIDE_VIEW.avif", 4000, 3000, "Vista aérea lateral de la casa, la piscina y los cerros", "exterior"),
  outsideTable: img("outsideTable", "OUTSIDE_TABLE.avif", 4000, 3000, "Comedor exterior junto a la piscina y sillas colgantes", "exterior"),
  mainRoom1: img("mainRoom1", "MAIN_ROOM_1.avif", 2668, 4000, "Habitación 1: cama king con vista al mar", "bedrooms", { roomId: "room-1" }),
  mainRoom2: img("mainRoom2", "MAIN_ROOM_2.avif", 4000, 2668, "Habitación 2: cama king, sofá y espejos decorativos", "bedrooms", { roomId: "room-2" }),
  mainRoom2b: img("mainRoom2b", "MAIN_ROOM_2_2.avif", 4000, 2628, "Habitación 2: TV y ventanal con vista al mar", "bedrooms", { roomId: "room-2" }),
  room3: img("room3", "ROOM_3.avif", 1034, 1856, "Habitación 3: dos camas de dos plazas", "bedrooms", { roomId: "room-3" }),
  room4: img("room4", "ROOM_4.avif", 1008, 1804, "Habitación 4: dos camas de dos plazas", "bedrooms", { roomId: "room-4" }),
  room5a: img("room5a", "ROOM_5_3.avif", 3056, 4000, "Habitación 5: dos camas de dos plazas", "bedrooms", { roomId: "room-5" }),
  room5b: img("room5b", "ROOM_5_2.avif", 4000, 2785, "Habitación 5: vista general de las camas", "bedrooms", { roomId: "room-5" }),
  room5c: img("room5c", "ROOM_5_4.avif", 4000, 2841, "Habitación 5: TV y clóset de madera", "bedrooms", { roomId: "room-5" }),
  living: img("living", "LIVING.avif", 900, 1600, "Sala con sofás y alfombra geométrica", "social"),
  terrace: img("terrace", "TERRACE.avif", 1040, 1858, "Balcón con vista al mar y a la piscina", "social"),
  bathroom1: img("bathroom1", "BATHROOM.avif", 4000, 3000, "Baño con lavatorio de sobreponer y ducha con mampara de vidrio", "bathrooms"),
  bathroom2: img("bathroom2", "BATHROOM_2.avif", 4000, 3000, "Baño con lavatorio de pedestal y acabados en piedra", "bathrooms"),
  bathroom3: img("bathroom3", "BATHROOM_3.avif", 2672, 4000, "Baño con iluminación cálida indirecta", "bathrooms"),
  poolNight: img("poolNight", "POOL_NIGHT.avif", 4000, 3000, "Piscina iluminada de noche", "night"),
  outsideNight: img("outsideNight", "OUTSIDE_NIGHT.avif", 4000, 3000, "Terraza y piscina iluminadas de noche", "night"),
  nightEntrance: img("nightEntrance", "NIGHT_ENTRANCE.avif", 4000, 3000, "Entrada iluminada de noche", "night"),
  insideNight: img("insideNight", "INSIDE_NIGHT.avif", 4000, 2642, "Cocina con isla y comedor de noche", "night"),
  insideNight2: img("insideNight2", "INSIDE_NIGHT_2.avif", 4000, 2755, "Comedor y escalera con luces cálidas", "night"),
  insideNight3: img("insideNight3", "INSIDE_NIGHT_3.avif", 4000, 2741, "Cocina abierta y comedor con lámparas colgantes", "night"),
} as const;

export type ImageId = keyof typeof images;
export type RoomId = "room-1" | "room-2" | "room-3" | "room-4" | "room-5";

const vid = (id: string, file: string, posterId: ImageId, title: string): VideoAsset => ({
  id,
  src: `/videos/${file}`,
  width: 1080,
  height: 1920,
  posterId,
  title,
});

export const videos = {
  hero: vid("hero", "OCEAN_ZOOM_IN.webm", "outsideDay", "El mar desde CASA NAO"),
  mainRoom1: vid("mainRoom1", "MAIN_ROOM_1_VIEW.webm", "mainRoom1", "Habitación 1"),
  mainRoom2: vid("mainRoom2", "SLIDING_COURTAINS.webm", "mainRoom2", "Habitación 2"),
  room3: vid("room3", "ROOM_3_VIEW.webm", "room3", "Habitación 3"),
  room4: vid("room4", "ROOM_4_VIEW.webm", "room4", "Habitación 4"),
  living: vid("living", "TOUR_LIVING.webm", "living", "Sala familiar"),
  kitchen: vid("kitchen", "KITCHEN_VIEW.webm", "insideNight3", "Cocina abierta"),
  terrace: vid("terrace", "TOUR_TERRACE_360.webm", "terrace", "Balcón"),
  tourOutside: vid("tourOutside", "OUTSIDE_360.webm", "outsideDay", "Fachada y piscina"),
  tourMainRoom: vid("tourMainRoom", "MAIN_ROOM_1_360.webm", "mainRoom1", "Habitación principal"),
} as const satisfies Record<string, VideoAsset>;

export type Room = {
  id: RoomId;
  name: string;
  detail: string;
  view: string;
  leadImage: ImageId;
  /** Only genuine footage of this room; omit rather than reuse another room's clip. */
  video?: keyof typeof videos;
};

export const rooms: Room[] = [
  { id: "room-1", name: "Habitación 1", detail: "Familiar: 1 cama king + 1 cama de plaza y media", view: "Vista al mar", leadImage: "mainRoom1", video: "mainRoom1" },
  { id: "room-2", name: "Habitación 2", detail: "Familiar: 1 cama king + 1 cama de plaza y media", view: "Vista al mar", leadImage: "mainRoom2", video: "mainRoom2" },
  { id: "room-3", name: "Habitación 3", detail: "Compartida: 2 camas de 2 plazas", view: "Habitación compartida", leadImage: "room3", video: "room3" },
  { id: "room-4", name: "Habitación 4", detail: "Compartida: 2 camas de 2 plazas", view: "Habitación compartida", leadImage: "room4", video: "room4" },
  { id: "room-5", name: "Habitación 5", detail: "Compartida: 2 camas de 2 plazas", view: "Habitación compartida", leadImage: "room5a" },
];

export const commonSpaces: {
  label: string;
  title: string;
  copy: string;
  leadImage: ImageId;
  video: keyof typeof videos;
}[] = [
  { label: "Sala", title: "La sala familiar", copy: 'TV 86", sofás en L y luz natural durante todo el día.', leadImage: "living", video: "living" },
  { label: "Cocina", title: "Cocina abierta", copy: "Equipada para cocinar en grupo, con ósmosis inversa y barra comedor.", leadImage: "insideNight3", video: "kitchen" },
  { label: "Balcón", title: "Balcón con vista al mar", copy: "Vista al mar y a la piscina de borde infinito.", leadImage: "terrace", video: "terrace" },
];

export const nightSlides: ImageId[] = [
  "poolNight",
  "outsideNight",
  "insideNight",
  "insideNight2",
  "insideNight3",
];

export const galleryGroups: { title: string; category: MediaCategory }[] = [
  { title: "Exterior y piscina", category: "exterior" },
  { title: "Habitaciones", category: "bedrooms" },
  { title: "Espacios sociales", category: "social" },
  { title: "Baños", category: "bathrooms" },
  { title: "De noche", category: "night" },
];

export const tours: { id: string; label: string; description: string; video: keyof typeof videos }[] = [
  { id: "exterior", label: "Exterior", description: "Recorre la fachada, la terraza y la piscina de borde infinito frente al mar.", video: "tourOutside" },
  { id: "balcon", label: "Balcón", description: "El balcón principal con vista al mar y a la piscina.", video: "terrace" },
  { id: "habitacion-principal", label: "Habitación principal", description: "La habitación 1, con cama king y vista al mar.", video: "tourMainRoom" },
];

export function imagesByCategory(category: MediaCategory): ImageAsset[] {
  return Object.values(images).filter((i) => i.category === category);
}
