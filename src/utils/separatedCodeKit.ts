import JSZip from 'jszip';
import { ESSENTIAL_ASSETS } from './assetKit';

import readmeMd from '../../separated-code/README.md?raw';
import indexHtml from '../../separated-code/html/index.html?raw';
import loginHtml from '../../separated-code/html/login.html?raw';
import dashboardHtml from '../../separated-code/html/dashboard.html?raw';
import tokensCss from '../../separated-code/css/tokens.css?raw';
import baseCss from '../../separated-code/css/base.css?raw';
import layoutCss from '../../separated-code/css/layout.css?raw';
import apiClientJs from '../../separated-code/javascript/api-client.js?raw';
import authJs from '../../separated-code/javascript/auth.js?raw';
import biometricsJs from '../../separated-code/javascript/biometrics.js?raw';
import dashboardJs from '../../separated-code/javascript/dashboard.js?raw';
import adminJs from '../../separated-code/javascript/admin.js?raw';
import backendServerJs from '../../separated-code/backend/server.js?raw';
import backendPackageJson from '../../separated-code/backend/package.json?raw';
import backendEnvExample from '../../separated-code/backend/.env.example?raw';
import databaseSchemaSql from '../../separated-code/database/udsm_presence.sql?raw';
import springPomXml from '../../separated-code/springboot/pom.xml?raw';
import springAppProps from '../../separated-code/springboot/src/main/resources/application.properties?raw';
import springAppJava from '../../separated-code/springboot/src/main/java/ac/tz/udsm/presence/PresenceApplication.java?raw';
import springEntitiesJava from '../../separated-code/springboot/src/main/java/ac/tz/udsm/presence/PresenceEntities.java?raw';
import springReposJava from '../../separated-code/springboot/src/main/java/ac/tz/udsm/presence/PresenceRepositories.java?raw';
import springControllerJava from '../../separated-code/springboot/src/main/java/ac/tz/udsm/presence/PresenceController.java?raw';
import designTokensRaw from '../../separated-code/assets/design-tokens.json?raw';

export interface SeparatedCodeFile {
  id: string;
  folder: 'html' | 'css' | 'javascript' | 'backend' | 'springboot' | 'database' | 'assets' | 'root';
  path: string;
  filename: string;
  description: string;
  content: string;
}

export const SEPARATED_CODE_FILES: SeparatedCodeFile[] = [
  {
    id: 'readme',
    folder: 'root',
    path: 'README.md',
    filename: 'README.md',
    description: 'Folder layout guide and startup instructions.',
    content: readmeMd,
  },
  {
    id: 'html-index',
    folder: 'html',
    path: 'html/index.html',
    filename: 'index.html',
    description: 'Entry landing page linking Login and Attendance Dashboard.',
    content: indexHtml,
  },
  {
    id: 'html-login',
    folder: 'html',
    path: 'html/login.html',
    filename: 'login.html',
    description: 'Standalone Login, Sign-Up, Email Verification & Reset HTML.',
    content: loginHtml,
  },
  {
    id: 'html-dashboard',
    folder: 'html',
    path: 'html/dashboard.html',
    filename: 'dashboard.html',
    description: 'Sofascore-style 3-column Attendance Dashboard & Biometric Modal HTML.',
    content: dashboardHtml,
  },
  {
    id: 'css-tokens',
    folder: 'css',
    path: 'css/tokens.css',
    filename: 'tokens.css',
    description: 'Blue (#0056D2), Black (#0A0F1A) & Orange (#EA580C) CSS variables.',
    content: tokensCss,
  },
  {
    id: 'css-base',
    folder: 'css',
    path: 'css/base.css',
    filename: 'base.css',
    description: 'Accessible base styles, >=44px targets & WCAG AA focus outlines.',
    content: baseCss,
  },
  {
    id: 'css-layout',
    folder: 'css',
    path: 'css/layout.css',
    filename: 'layout.css',
    description: 'Backdrop split auth view, 3-column dashboard grid & camera modal CSS.',
    content: layoutCss,
  },
  {
    id: 'js-api',
    folder: 'javascript',
    path: 'javascript/api-client.js',
    filename: 'api-client.js',
    description: 'In-memory Bearer token session manager & fetch helper.',
    content: apiClientJs,
  },
  {
    id: 'js-auth',
    folder: 'javascript',
    path: 'javascript/auth.js',
    filename: 'auth.js',
    description: 'Login, sign-up, 6-digit email verification & password reset JS.',
    content: authJs,
  },
  {
    id: 'js-bio',
    folder: 'javascript',
    path: 'javascript/biometrics.js',
    filename: 'biometrics.js',
    description: 'Student-only webcam capture, brightness check & facial verification JS.',
    content: biometricsJs,
  },
  {
    id: 'js-dash',
    folder: 'javascript',
    path: 'javascript/dashboard.js',
    filename: 'dashboard.js',
    description: 'Live session filtering, roster rendering & CSV attendance export JS.',
    content: dashboardJs,
  },
  {
    id: 'js-admin',
    folder: 'javascript',
    path: 'javascript/admin.js',
    filename: 'admin.js',
    description: 'CSV bulk student upload, individual entry, venue & session CRUD JS.',
    content: adminJs,
  },
  {
    id: 'backend-server',
    folder: 'backend',
    path: 'backend/server.js',
    filename: 'server.js',
    description: 'Standalone Node.js + Express backend with Nodemailer & auth routes.',
    content: backendServerJs,
  },
  {
    id: 'backend-pkg',
    folder: 'backend',
    path: 'backend/package.json',
    filename: 'package.json',
    description: 'Backend dependencies (express, mysql2, nodemailer, dotenv).',
    content: backendPackageJson,
  },
  {
    id: 'backend-env',
    folder: 'backend',
    path: 'backend/.env.example',
    filename: '.env.example',
    description: 'Server environment template for MySQL (DB_USER, DB_PASSWORD) and SMTP.',
    content: backendEnvExample,
  },
  {
    id: 'database-sql',
    folder: 'database',
    path: 'database/udsm_presence.sql',
    filename: 'udsm_presence.sql',
    description: 'MySQL/MariaDB relational schema for udsm_presence (users, courses, sessions, attendance).',
    content: databaseSchemaSql,
  },
  {
    id: 'spring-pom',
    folder: 'springboot',
    path: 'springboot/pom.xml',
    filename: 'pom.xml',
    description: 'Spring Boot 3.4 Maven configuration with JPA, MySQL Connector/J, Mail & BCrypt.',
    content: springPomXml,
  },
  {
    id: 'spring-props',
    folder: 'springboot',
    path: 'springboot/src/main/resources/application.properties',
    filename: 'application.properties',
    description: 'Spring Boot MySQL / phpMyAdmin datasource config reading DB_USER & DB_PASSWORD.',
    content: springAppProps,
  },
  {
    id: 'spring-app',
    folder: 'springboot',
    path: 'springboot/src/main/java/ac/tz/udsm/presence/PresenceApplication.java',
    filename: 'PresenceApplication.java',
    description: 'Spring Boot main entrypoint and CORS policy.',
    content: springAppJava,
  },
  {
    id: 'spring-entities',
    folder: 'springboot',
    path: 'springboot/src/main/java/ac/tz/udsm/presence/PresenceEntities.java',
    filename: 'PresenceEntities.java',
    description: 'JPA entities mapped to udsm_presence MySQL tables.',
    content: springEntitiesJava,
  },
  {
    id: 'spring-repos',
    folder: 'springboot',
    path: 'springboot/src/main/java/ac/tz/udsm/presence/PresenceRepositories.java',
    filename: 'PresenceRepositories.java',
    description: 'Spring Data JPA repositories for parameterized queries.',
    content: springReposJava,
  },
  {
    id: 'spring-controller',
    folder: 'springboot',
    path: 'springboot/src/main/java/ac/tz/udsm/presence/PresenceController.java',
    filename: 'PresenceController.java',
    description: 'Spring Boot REST controller for auth, biometrics, sessions & admin endpoints.',
    content: springControllerJava,
  },
  {
    id: 'asset-tokens',
    folder: 'assets',
    path: 'assets/design-tokens.json',
    filename: 'design-tokens.json',
    description: 'Institutional color, font & accessibility JSON tokens.',
    content: designTokensRaw,
  },
];

export async function downloadSeparatedCodeZip(): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('udsm-presence-separated-code');
  if (!root) return;

  for (const file of SEPARATED_CODE_FILES) {
    root.file(file.path, file.content);
  }

  for (const asset of ESSENTIAL_ASSETS) {
    root.file(`assets/${asset.folder}/${asset.filename}`, asset.svg);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'udsm-presence-separated-code.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
