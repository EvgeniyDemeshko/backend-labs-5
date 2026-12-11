import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  app.enableCors();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  const keycloakUrl = process.env.KEYCLOAK_URL ?? 'http://localhost:8080';
  const realm = process.env.KEYCLOAK_REALM ?? 'yevhenii';
  const issuer = `${keycloakUrl}/realms/${realm}/protocol/openid-connect`;
  const config = new DocumentBuilder()
    .setTitle('Categories and Products API')
    .setDescription(
      'API категорій і товарів. Читання вимагає роль ProductsApiViewer, зміна даних — ProductsApiWriter.',
    )
    .setVersion('1.0.0')
    .addServer('http://localhost:3000', 'Main API Server')
    .addOAuth2(
      {
        type: 'oauth2',
        description: 'Keycloak products-app, потік authorization code.',
        flows: {
          authorizationCode: {
            authorizationUrl: `${issuer}/auth`,
            tokenUrl: `${issuer}/token`,
            scopes: {
              openid: 'OpenID',
              profile: 'Профіль користувача',
              email: 'Email',
            },
          },
        },
      },
      'authorizationCode',
    )
    .addOAuth2(
      {
        type: 'oauth2',
        description: 'Keycloak products-app, потік client credentials.',
        flows: {
          clientCredentials: {
            tokenUrl: `${issuer}/token`,
            scopes: {
              openid: 'OpenID',
            },
          },
        },
      },
      'clientCredentials',
    )
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
      oauth2RedirectUrl: 'http://localhost:3000/api/oauth2-redirect.html',
      initOAuth: {
        clientId: process.env.KEYCLOAK_CLIENT_ID ?? 'products-app',
        clientSecret:
          process.env.KEYCLOAK_CLIENT_SECRET ?? 'products-app-secret',
        scopes: ['openid', 'profile'],
        usePkceWithAuthorizationCodeGrant: true,
      },
    },
  });

  await app.listen(process.env.PORT ?? 3000);
}

void bootstrap();
