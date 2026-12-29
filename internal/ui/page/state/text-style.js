const roles = ["heading", "body"];

/**
 * The CSS properties of the chosen sizes, weights and styles.
 */
export function textProperties(values) {
  return roles.flatMap((role) => [
    [`--scale-${role}`, String(values[`${role}Size`] / 100)],
    [`--weight-${role}`, values[`${role}Weight`]],
    [`--style-${role}`, values[`${role}Style`]],
  ]);
}
