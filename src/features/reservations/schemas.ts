import { z } from "zod";
import { isIsoDate, todayIso } from "@/lib/dates";
import { isPeruvianMobile } from "@/lib/phone";
import { PROPERTY_MAX_GUESTS, validateStayDates } from "./rules";

export const isoDateSchema = z
  .string()
  .refine(isIsoDate, "Fecha inválida");

const nameRegex = /^[\p{L}][\p{L} '.\-]{1,49}$/u;

const docRefinement = (type: "DNI" | "CE" | "PASSPORT", n: string) => {
  const value = n.trim();
  if (type === "DNI") return /^\d{8}$/.test(value);
  if (type === "CE") return /^\d{9}$/.test(value);
  return /^[A-Z0-9]{6,12}$/i.test(value);
};

export const phoneE164Schema = z
  .string()
  .trim()
  .regex(
    /^\+\d{7,15}$/,
    "Ingresa un celular válido con código de país (ej. +51 987 654 321)",
  )
  .refine(
    (v) => !v.startsWith("+51") || isPeruvianMobile(v),
    "El celular peruano debe tener 9 dígitos y empezar con 9 (ej. 987 654 321)",
  );

const firstNameSchema = z
  .string()
  .trim()
  .min(2, "Ingresa tus nombres")
  .max(50, "Máximo 50 caracteres")
  .regex(nameRegex, "Nombre inválido");

const lastNameSchema = z
  .string()
  .trim()
  .min(2, "Ingresa tus apellidos")
  .max(50, "Máximo 50 caracteres")
  .regex(nameRegex, "Apellido inválido");

const emailSchema = z
  .string()
  .trim()
  .max(254, "Correo demasiado largo")
  .email("Correo inválido")
  .transform((v) => v.toLowerCase());

const messageSchema = z
  .string()
  .trim()
  .max(1000, "Máximo 1000 caracteres")
  .optional()
  .or(z.literal(""))
  .transform((v) => (v ? v : null));

export const guestsSchema = z.coerce
  .number()
  .int("Número de huéspedes inválido")
  .min(1, "Mínimo 1 huésped")
  .max(PROPERTY_MAX_GUESTS, `Máximo ${PROPERTY_MAX_GUESTS} huéspedes`);

export const reservationInputSchema = z
  .object({
    checkIn: z.string(),
    checkOut: z.string(),
    guests: guestsSchema,
    docType: z.enum(["DNI", "CE", "PASSPORT"]),
    docNumber: z
      .string()
      .trim()
      .min(6, "Documento demasiado corto")
      .max(20, "Documento demasiado largo"),
    firstName: firstNameSchema,
    lastName: lastNameSchema,
    email: emailSchema,
    phone: phoneE164Schema,
    message: messageSchema,
    consent: z
      .union([z.literal("on"), z.literal(true), z.literal("true")], {
        errorMap: () => ({ message: "Debes aceptar los términos" }),
      })
      .transform(() => true as const),
    submissionKey: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
    quotedTotalCents: z.coerce.number().int().nonnegative().optional(),
  })
  .superRefine((data, ctx) => {
    const dateErrors = validateStayDates(data.checkIn, data.checkOut, todayIso());
    for (const [path, message] of Object.entries(dateErrors)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    }
    if (!docRefinement(data.docType, data.docNumber)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["docNumber"],
        message:
          data.docType === "DNI"
            ? "DNI debe tener 8 dígitos"
            : data.docType === "CE"
              ? "CE debe tener 9 dígitos"
              : "Pasaporte de 6 a 12 caracteres",
      });
    }
  });

export type ReservationInput = z.infer<typeof reservationInputSchema>;

/** Admin edits of a rejected request: same contact rules as the public form. */
export const reservationContactEditSchema = z.object({
  firstName: firstNameSchema,
  lastName: lastNameSchema,
  email: emailSchema,
  phone: phoneE164Schema,
  guests: guestsSchema,
  message: messageSchema,
});

export const adminNotesSchema = z.string().max(4000, "Máximo 4000 caracteres");

export function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return fieldErrors;
}
