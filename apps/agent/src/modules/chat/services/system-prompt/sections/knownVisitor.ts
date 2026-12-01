import { KnownVisitorDetails } from "../../../chat.types";

export function buildKnownVisitorSection(
    knownVisitorDetails?: KnownVisitorDetails
): string {
    const knownLines = [
        knownVisitorDetails?.name ? `name: ${knownVisitorDetails.name}` : "",
        knownVisitorDetails?.email ? `email: ${knownVisitorDetails.email}` : "",
    ].filter(Boolean);

    if (knownLines.length === 0) return "";

    return `<known_visitor>
Visitor already provided: ${knownLines.join(", ")}.
Reuse for tickets; do not ask again.
</known_visitor>`;
}
