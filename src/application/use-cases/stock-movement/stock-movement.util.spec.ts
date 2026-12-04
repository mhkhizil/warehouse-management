import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { assertSufficient, resolveRequirements } from './stock-movement.util';

const bom = [
  {
    componentItemId: 2,
    quantity: 4,
    isOptional: false,
    componentItem: { id: 2, name: 'Piston' },
  },
  {
    componentItemId: 3,
    quantity: 2,
    isOptional: false,
    componentItem: { id: 3, name: 'Bolt' },
  },
  {
    componentItemId: 4,
    quantity: 1,
    isOptional: true,
    componentItem: { id: 4, name: 'Gasket' },
  },
];

describe('resolveRequirements', () => {
  it('multiplies every non-optional BOM line by the parent quantity', () => {
    const requirements = resolveRequirements(bom, 3);

    expect(requirements).toEqual([
      { componentItemId: 2, quantity: 12 },
      { componentItemId: 3, quantity: 6 },
    ]);
  });

  it('ignores optional BOM lines when no override is supplied', () => {
    const requirements = resolveRequirements(bom, 1, []);

    expect(
      requirements.map((requirement) => requirement.componentItemId),
    ).toEqual([2, 3]);
  });

  it('uses the override quantity as the total for optional lines', () => {
    const requirements = resolveRequirements(bom, 5, [
      { componentItemId: 4, quantity: 3 },
    ]);

    expect(requirements).toEqual([
      { componentItemId: 2, quantity: 20 },
      { componentItemId: 3, quantity: 10 },
      { componentItemId: 4, quantity: 3 },
    ]);
  });

  it('rejects overrides for components that are not in the BOM', () => {
    expect(() =>
      resolveRequirements(bom, 1, [{ componentItemId: 99, quantity: 1 }]),
    ).toThrow(BadRequestException);

    expect(() =>
      resolveRequirements(bom, 1, [{ componentItemId: 99, quantity: 1 }]),
    ).toThrow(/not part of the bill of materials/);
  });

  it('rejects overrides for non-optional components', () => {
    expect(() =>
      resolveRequirements(bom, 1, [{ componentItemId: 2, quantity: 1 }]),
    ).toThrow(BadRequestException);

    expect(() =>
      resolveRequirements(bom, 1, [{ componentItemId: 2, quantity: 1 }]),
    ).toThrow(/only allowed for optional components/);
  });

  it('rejects duplicate overrides for the same component', () => {
    expect(() =>
      resolveRequirements(bom, 1, [
        { componentItemId: 4, quantity: 1 },
        { componentItemId: 4, quantity: 2 },
      ]),
    ).toThrow(/Duplicate override/);
  });
});

describe('assertSufficient', () => {
  it('throws with the item name, required and available quantities', () => {
    expect(() => assertSufficient('Piston', 3, 4)).toThrow(BadRequestException);
    expect(() => assertSufficient('Piston', 3, 4)).toThrow(
      'Insufficient stock for item Piston. Required: 4, Available: 3',
    );
  });

  it('does not throw when available stock covers the requirement', () => {
    expect(() => assertSufficient('Piston', 4, 4)).not.toThrow();
    expect(() => assertSufficient('Piston', 10, 4)).not.toThrow();
  });
});
