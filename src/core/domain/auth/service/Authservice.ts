import {
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';

import { SinginUserDto } from '../dto/SigninUserDto';
import { JwtService } from '@nestjs/jwt';
import type { SignOptions } from 'jsonwebtoken';
import { IUserRepository } from '../../user/port/repository-port/IUserRepositoryPort';
import { PrismaUserRepository } from '../../user/repository/PrismaUserRepository';
import { PrismaClient } from '../../../../generated/prisma/client';
import { verify } from 'argon2';

@Injectable()
export class AuthService {
  constructor(
    @Inject() private userRepository: IUserRepository,
    @Inject() private jwtService: JwtService,
  ) {}
  async validateUser(credentials: SinginUserDto): Promise<string> {
    const result = await this.userRepository.find({ email: credentials.email });
    let isValid;
    if (result) {
      try {
        isValid = await verify(result.password, credentials.password);
      } catch (e) {
        return null;
      }

      if (isValid) {
        Logger.log('User logged in', result.email);
        return this.jwtService.sign(
          {
            id: result.id,
            email: result.email,
            role: result.role,
            phone: result.phone,
          },
          {
            expiresIn: (process.env.JWT_EXPIRES_IN ||
              '24h') as SignOptions['expiresIn'],
          },
        );
      } else return null;
    }
    return null;
  }

  async login(user: any) {
    const payload = { username: user.username, sub: user.userId };
    return {
      access_token: this.jwtService.sign(payload, {
        expiresIn: (process.env.JWT_EXPIRES_IN ||
          '24h') as SignOptions['expiresIn'],
      }),
    };
  }
}
