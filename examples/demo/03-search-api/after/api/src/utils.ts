export function toSlug(title: string) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

export function isStaff(tags: string[]) {
  return tags.filter((t) => t === "staff").length > 0;
}
