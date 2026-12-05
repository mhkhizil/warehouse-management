import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UsersController } from './users.controller';
import { UserRole } from '../../core/common/type/UserEnum';

const ADMIN = UserRole.ADMIN;
const STAFF = UserRole.STAFF;

const buildBody = (role: UserRole) => ({
  name: 'Jane Doe',
  email: 'jane@example.com',
  phone: '09123456789',
  role,
});

const buildRequest = (actorId: number) => ({
  user: { user: { id: actorId } },
});

describe('UsersController - updateUser permissions', () => {
  let controller: UsersController;
  let updateUserUseCase: { execute: ReturnType<typeof vi.fn> };
  let prisma: { user: { findUnique: ReturnType<typeof vi.fn> } };

  beforeEach(() => {
    updateUserUseCase = { execute: vi.fn().mockResolvedValue({ id: 2 }) };
    prisma = { user: { findUnique: vi.fn() } };

    controller = new UsersController(
      {} as any, // GetUserUseCase
      {} as any, // CreateUserUseCase
      {} as any, // GetUserListWithFilterUseCase
      updateUserUseCase as any,
      {} as any, // UpdateProfileUseCase
      {} as any, // DeleteUserUseCase
      prisma as any,
      {} as any, // LocalFileUploadService
    );
  });

  /** Prisma lookup per user id (actor role / target role). */
  const mockRoles = (actorRole: UserRole, targetRole?: UserRole) => {
    prisma.user.findUnique.mockImplementation(
      ({ where }: { where: { id: number } }) => {
        if (where.id === 1) return Promise.resolve({ role: actorRole });
        if (targetRole) return Promise.resolve({ role: targetRole });
        return Promise.resolve(null);
      },
    );
  };

  it('blocks a STAFF user from updating another user', async () => {
    mockRoles(STAFF, STAFF);

    await expect(
      controller.updateUser(buildBody(STAFF), { id: '2' }, buildRequest(1)),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(updateUserUseCase.execute).not.toHaveBeenCalled();
  });

  it('blocks a STAFF user from promoting themselves to ADMIN', async () => {
    mockRoles(STAFF, STAFF);

    await expect(
      controller.updateUser(buildBody(ADMIN), { id: '1' }, buildRequest(1)),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(updateUserUseCase.execute).not.toHaveBeenCalled();
  });

  it('lets a STAFF user update their own profile while keeping their role', async () => {
    mockRoles(STAFF, STAFF);

    await controller.updateUser(
      buildBody(STAFF),
      { id: '1' },
      buildRequest(1),
    );

    expect(updateUserUseCase.execute).toHaveBeenCalledTimes(1);
    expect(updateUserUseCase.execute.mock.calls[0][0]).toMatchObject({
      id: '1',
      role: STAFF,
    });
  });

  it('lets an ADMIN change another user role', async () => {
    mockRoles(ADMIN);

    await controller.updateUser(
      buildBody(ADMIN),
      { id: '2' },
      buildRequest(1),
    );

    expect(updateUserUseCase.execute.mock.calls[0][0]).toMatchObject({
      id: '2',
      role: ADMIN,
    });
  });

  it('rejects a non numeric user id', async () => {
    mockRoles(ADMIN);

    await expect(
      controller.updateUser(buildBody(ADMIN), { id: 'abc' }, buildRequest(1)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns 403 when the acting user no longer exists', async () => {
    prisma.user.findUnique.mockResolvedValueOnce(null);

    await expect(
      controller.updateUser(buildBody(STAFF), { id: '1' }, buildRequest(1)),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
