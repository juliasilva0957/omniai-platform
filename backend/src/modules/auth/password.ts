// Apply only on creation or change. Existing passwords still work at login.
export const passwordGuidance = "Use uma senha pouco comum com pelo menos 15 caracteres e até 72 bytes.";

export function validPassword(value: unknown): value is string {
    if (typeof value !== "string" || Buffer.byteLength(value) > 72 ||
        [...value.trim()].length < 15 || value.includes("\0")) return false;

    const normalized = value.normalize("NFKC").toLowerCase().replace(/\s/g, "");
    return !/^(?:password|senha|qwerty|1234567890|administrador|omniai|abcdefghij)[\d!@#$%]*$/.test(normalized)
        && !/^(.{1,8})\1+$/u.test(normalized);
}
