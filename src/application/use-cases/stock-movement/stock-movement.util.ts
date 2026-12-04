import { BadRequestException } from '@nestjs/common';

/**
 * Minimal shape of a bill-of-materials line needed to resolve requirements.
 * It intentionally does not depend on the Prisma `ItemComponent` type so the
 * util stays pure and trivially unit-testable.
 */
export type BomLineLike = {
  componentItemId: number;
  /** Component units per ONE parent unit. */
  quantity: number;
  isOptional?: boolean;
  componentItem?: { id?: number; name?: string } | null;
};

/** Extra components requested on top of the mandatory BOM lines. */
export type ComponentOverride = {
  componentItemId: number;
  /** TOTAL units to consume for the whole operation. */
  quantity: number;
};

/** Component units that must be consumed / produced by the operation. */
export type StockRequirement = {
  componentItemId: number;
  quantity: number;
};

/**
 * Resolves the component units consumed by assembling `parentQuantity` parent
 * units.
 *
 * - every NON-optional BOM line contributes `line.quantity * parentQuantity`.
 * - optional BOM lines are skipped unless an override is supplied for them, in
 *   which case the override `quantity` is used verbatim (it is already a total
 *   for the whole operation, not a per-parent-unit value).
 * - overrides that reference an unknown component or a mandatory component are
 *   rejected.
 */
export function resolveRequirements(
  bomLines: BomLineLike[],
  parentQuantity: number,
  overrides?: ComponentOverride[],
): StockRequirement[] {
  if (!Array.isArray(bomLines) || bomLines.length === 0) {
    throw new BadRequestException(
      'Item has no bill of materials; add components first',
    );
  }

  const optionalComponentIds = new Set(
    bomLines
      .filter((line) => line.isOptional)
      .map((line) => line.componentItemId),
  );
  const bomComponentIds = new Set(bomLines.map((line) => line.componentItemId));

  const overridesByComponent = new Map<number, number>();
  for (const override of overrides ?? []) {
    if (!bomComponentIds.has(override.componentItemId)) {
      throw new BadRequestException(
        `Component item ${override.componentItemId} is not part of the bill of materials of this item`,
      );
    }

    if (!optionalComponentIds.has(override.componentItemId)) {
      throw new BadRequestException(
        `Component item ${override.componentItemId} is a required component; overrides are only allowed for optional components`,
      );
    }

    if (overridesByComponent.has(override.componentItemId)) {
      throw new BadRequestException(
        `Duplicate override for component item ${override.componentItemId}`,
      );
    }

    if (!Number.isInteger(override.quantity) || override.quantity < 1) {
      throw new BadRequestException(
        `Override quantity for component item ${override.componentItemId} must be a positive integer`,
      );
    }

    overridesByComponent.set(override.componentItemId, override.quantity);
  }

  const requirements: StockRequirement[] = [];

  for (const line of bomLines) {
    if (line.isOptional) {
      const overrideQuantity = overridesByComponent.get(line.componentItemId);
      if (overrideQuantity === undefined) {
        continue;
      }

      requirements.push({
        componentItemId: line.componentItemId,
        quantity: overrideQuantity,
      });
      continue;
    }

    requirements.push({
      componentItemId: line.componentItemId,
      quantity: line.quantity * parentQuantity,
    });
  }

  return requirements;
}

/**
 * Throws a clear BadRequest when `available` cannot cover `required`.
 */
export function assertSufficient(
  label: string,
  available: number,
  required: number,
): void {
  if (available < required) {
    throw new BadRequestException(
      `Insufficient stock for item ${label}. Required: ${required}, Available: ${available}`,
    );
  }
}
