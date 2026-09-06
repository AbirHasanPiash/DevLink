import { mockDeep, type DeepMockProxy } from 'jest-mock-extended';
import type { PrismaService } from '../../prisma/prisma.service';

export type PrismaMock = DeepMockProxy<PrismaService>;

/**
 * A fully-typed Prisma double.
 *
 * `$transaction` is wired to invoke its callback with the same mock, so service
 * code that runs inside a transaction is exercised exactly as it is written —
 * no separate "transactional" code path in tests.
 */
export function createPrismaMock(): PrismaMock {
  const prisma = mockDeep<PrismaService>();

  (prisma.$transaction as unknown as jest.Mock).mockImplementation(
    async (arg: unknown): Promise<unknown> => {
      if (typeof arg === 'function') return (arg as (tx: unknown) => unknown)(prisma);
      // Array form: `$transaction([op1, op2])`
      return Promise.all(arg as Promise<unknown>[]);
    },
  );

  return prisma;
}
