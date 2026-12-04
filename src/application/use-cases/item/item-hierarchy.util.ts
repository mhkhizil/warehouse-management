import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';

const MAX_HIERARCHY_DEPTH = 100;

/**
 * Returns true when making `candidateParentId` the parent of `childId` would
 * create a cycle in the item hierarchy (A -> B -> A), including the trivial
 * self-parent case.
 *
 * The walk is bounded by MAX_HIERARCHY_DEPTH to protect against pre-existing
 * corrupt data that already contains a loop.
 */
export async function wouldCreateParentCycle(
  itemRepository: IItemRepository,
  candidateParentId: number,
  childId: number,
): Promise<boolean> {
  if (candidateParentId === childId) {
    return true;
  }

  let currentId: number | null = candidateParentId;
  let depth = 0;

  while (currentId !== null && depth < MAX_HIERARCHY_DEPTH) {
    if (currentId === childId) {
      return true;
    }

    const current = await itemRepository.findById(currentId);
    currentId = current?.parentItemId ?? null;
    depth += 1;
  }

  return false;
}
