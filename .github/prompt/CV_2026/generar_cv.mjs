import fs from 'fs';
import path from 'path';
import {
  Document, Packer, Paragraph, TextRun, AlignmentType, BorderStyle, TabStopType,
  Table, TableRow, TableCell, WidthType, ExternalHyperlink, LevelFormat, ShadingType,
} from 'docx';

const OUT_DIR = process.argv[2];
const NAVY = '1F3864';
const ACCENT = '2E75B6';
const GRAY = '595959';
const FONT = 'Calibri';
const RIGHT_TAB = 10800; // ancho útil aprox. (twips) con márgenes de 0.6"

// ---------- helpers ----------
const run = (text, o = {}) => new TextRun({ text, font: FONT, size: o.size ?? 20, bold: o.bold, italics: o.italics, color: o.color });

const richRuns = (text, o = {}) => {
  // **negrita** soportado
  return text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map(p =>
    p.startsWith('**') ? run(p.slice(2, -2), { ...o, bold: true }) : run(p, o));
};

const link = (label, url, size = 19) => new ExternalHyperlink({
  link: url,
  children: [new TextRun({ text: label, font: FONT, size, color: ACCENT, underline: {} })],
});

const heading = (text) => new Paragraph({
  spacing: { before: 200, after: 80 },
  border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: ACCENT, space: 2 } },
  children: [run(text.toUpperCase(), { bold: true, size: 24, color: NAVY })],
});

const para = (text, o = {}) => new Paragraph({
  spacing: { after: o.after ?? 60 },
  alignment: o.align ?? AlignmentType.JUSTIFIED,
  children: richRuns(text, o),
});

const bullet = (text, o = {}) => new Paragraph({
  numbering: { reference: 'bullets', level: 0 },
  spacing: { after: 30 },
  alignment: AlignmentType.LEFT,
  children: richRuns(text, o),
});

const roleHeader = (company, location, role, dates) => [
  new Paragraph({
    spacing: { before: 120, after: 0 },
    tabStops: [{ type: TabStopType.RIGHT, position: RIGHT_TAB }],
    children: [run(company, { bold: true, size: 22, color: NAVY }), run(`\t${location}`, { size: 19, color: GRAY, italics: true })],
  }),
  new Paragraph({
    spacing: { after: 40 },
    tabStops: [{ type: TabStopType.RIGHT, position: RIGHT_TAB }],
    children: [run(role, { bold: true, size: 21, color: ACCENT }), run(`\t${dates}`, { size: 19, bold: true, color: GRAY })],
  }),
];

const projectHeader = (title, impact) => [
  new Paragraph({ spacing: { before: 100, after: 20 }, children: [run(title, { bold: true, size: 21, color: NAVY })] }),
  ...(impact ? [new Paragraph({
    spacing: { after: 30 },
    shading: { type: ShadingType.CLEAR, fill: 'E8F1FA', color: 'auto' },
    children: [run(`  ${impact}  `, { bold: true, size: 19, color: ACCENT })],
  })] : []),
];

const noBorders = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
};

// Tabla de 2 columnas: etiqueta | contenido
const skillsTable = (rows) => new Table({
  width: { size: 100, type: WidthType.PERCENTAGE },
  borders: noBorders,
  rows: rows.map(([label, value]) => new TableRow({
    children: [
      new TableCell({ width: { size: 24, type: WidthType.PERCENTAGE }, margins: { top: 30, bottom: 30, left: 60, right: 60 },
        children: [new Paragraph({ children: [run(label, { bold: true, size: 19, color: NAVY })] })] }),
      new TableCell({ width: { size: 76, type: WidthType.PERCENTAGE }, margins: { top: 30, bottom: 30, left: 60, right: 60 },
        children: [new Paragraph({ children: [run(value, { size: 19 })] })] }),
    ],
  })),
});

// Bloque de competencias clave en 3 columnas (muy visible para reclutadores / ATS)
const competencyGrid = (items) => {
  const cols = 3;
  const rows = [];
  for (let i = 0; i < items.length; i += cols) {
    rows.push(new TableRow({
      children: Array.from({ length: cols }, (_, j) => new TableCell({
        width: { size: 33, type: WidthType.PERCENTAGE },
        shading: { type: ShadingType.CLEAR, fill: 'F2F6FB', color: 'auto' },
        margins: { top: 40, bottom: 40, left: 80, right: 80 },
        children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [run(items[i + j] ? `✔ ${items[i + j]}` : '', { size: 19, bold: true, color: NAVY })] })],
      })),
    }));
  }
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { ...noBorders, insideHorizontal: { style: BorderStyle.SINGLE, size: 6, color: 'FFFFFF' }, insideVertical: { style: BorderStyle.SINGLE, size: 6, color: 'FFFFFF' } },
    rows,
  });
};

const header = (name, title, contactLine, links) => [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 0 }, children: [run(name, { bold: true, size: 40, color: NAVY })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [run(title, { bold: true, size: 23, color: ACCENT })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 20 }, children: [run(contactLine, { size: 19, color: GRAY })] }),
  new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { after: 80 },
    children: links.flatMap((l, i) => (i ? [run('  •  ', { size: 19, color: GRAY }), link(l[0], l[1])] : [link(l[0], l[1])])),
  }),
];

const buildDoc = (title, children) => new Document({
  creator: 'Roberto Cesar Recinos Flores',
  title,
  styles: { default: { document: { run: { font: FONT, size: 20 } } } },
  numbering: {
    config: [{
      reference: 'bullets',
      levels: [{ level: 0, format: LevelFormat.BULLET, text: '▪', alignment: AlignmentType.LEFT,
        style: { run: { color: ACCENT }, paragraph: { indent: { left: 340, hanging: 220 } } } }],
    }],
  },
  sections: [{
    properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 720, bottom: 720, left: 720, right: 720 } } },
    children,
  }],
});

const GITHUB = ['github.com/roberto0590', 'https://github.com/roberto0590'];
const LINKEDIN = ['linkedin.com/in/TU-PERFIL', 'https://www.linkedin.com/in/TU-PERFIL'];
const CERTS_URL = 'https://drive.google.com/drive/folders/1yp1TwGGe94D1JV8N8cWs-G9PUZf6R8v5?usp=drive_link';

// =====================================================================
// VERSIÓN LOCAL (ESPAÑOL) – El Salvador / Centroamérica
// =====================================================================
const local = buildDoc('CV Roberto Cesar Recinos Flores - El Salvador', [
  ...header(
    'ROBERTO CÉSAR RECINOS FLORES',
    'Team Leader AWS & IA Generativa  |  Arquitecto de Soluciones Cloud  |  Java · Python',
    'Santa Tecla, La Libertad, El Salvador  •  (503) 7607-5221  •  roberto0590@hotmail.com',
    [GITHUB, LINKEDIN, ['Certificaciones', CERTS_URL]],
  ),

  heading('Perfil Profesional'),
  para('Profesional en Ingeniería de Sistemas con **más de 12 años de experiencia** en desarrollo de software y liderazgo técnico en el **sector bancario y financiero** (Banco Cuscatlán, Equifax). Especialista en **Inteligencia Artificial Generativa sobre AWS** (Amazon Bedrock, agentes de IA, RAG) y en **arquitecturas de microservicios Java / Spring Boot**. He llevado a producción agentes de IA que **redujeron 30% los tiempos de atención** y **aumentaron 40% la productividad**, con **ROI positivo desde el primer mes**. Combino visión de negocio, cumplimiento regulatorio y liderazgo de equipos ágiles para entregar soluciones seguras, escalables y medibles.'),

  heading('Competencias Clave'),
  competencyGrid([
    'IA Generativa y Agentes IA', 'Amazon Bedrock · RAG · LLMs', 'Arquitectura Cloud AWS / GCP',
    'Microservicios Java / Spring', 'Arquitectura Hexagonal · DDD', 'DevSecOps · CI/CD',
    'Liderazgo de Equipos · Scrum', 'Banca Digital y Regulación', 'Automatización de Procesos',
  ]),

  heading('Logros Destacados'),
  bullet('**−30% en tiempos de atención** con asistentes de IA para Contact Center, Agencias, Televentas, Empresas y Riesgos.'),
  bullet('**+40% de productividad** en las áreas de Riesgos y Legal con extracción automática de datos de documentos mediante IA.'),
  bullet('**Agente IA de cobranza preventiva** con costo de **$800/mes** frente a **$1,000–$1,500/mes** por gestor humano: ROI positivo inmediato.'),
  bullet('**Migración de aplicaciones core** on-premise a AWS y Google Cloud, reduciendo costos operativos de la empresa.'),
  bullet('Liderazgo de **proyectos regionales** con cumplimiento regulatorio **SUGEF (Costa Rica)**.'),

  heading('Experiencia Profesional'),
  ...roleHeader('BANCO CUSCATLÁN', 'Santa Tecla, El Salvador', 'Team Leader AWS & AI Developer', 'Ene 2025 – Actualidad'),
  bullet('Lidero el equipo de desarrollo de soluciones de **IA Generativa y arquitectura cloud AWS** para la banca digital.'),
  bullet('Diseño e implemento **agentes de IA y soluciones LLM en Python** sobre **Amazon Bedrock** (Knowledge Bases, AgentCore, Strands Agents).'),
  bullet('Construyo **flujos RAG**, cadenas de razonamiento e ingeniería de prompts con **LangChain** y Bedrock.'),
  bullet('Defino y administro la arquitectura AWS: IAM, S3, API Gateway, Cognito, DynamoDB, Athena, EC2, EKS, VPC, Lambda y CloudWatch.'),
  bullet('Desarrollo soluciones bancarias con **Java (Spring Boot, Spring Cloud, Spring Security), Quarkus**, .NET y Angular, aplicando **arquitectura hexagonal** y AOP.'),
  bullet('Gestiono pipelines **CI/CD en Jenkins** con quality gates de **SonarQube** y análisis de seguridad con **Fortify**.'),
  bullet('Automatizo procesos empresariales con **Power Automate y SharePoint**; gestión ágil con Scrum, Jira (JQL), Confluence y ServiceNow.'),

  ...roleHeader('BANCO CUSCATLÁN', 'Santa Tecla, El Salvador', 'Team Leader', 'Jul 2024 – Dic 2024'),
  bullet('Lideré el desarrollo de **microservicios en AWS** para la **banca en línea y la tienda virtual** del banco.'),
  bullet('Stack: Java, Angular, Python, Docker, Kubernetes, PostgreSQL, Sybase y SQL Server.'),
  bullet('Estandaricé la documentación técnica en Confluence y la gestión ágil del equipo en Jira.'),

  ...roleHeader('EQUIFAX', 'San Salvador, El Salvador', 'Team Leader', 'Sep 2020 – May 2024'),
  bullet('Gestioné **proyectos regionales de alto impacto** con cumplimiento regulatorio (**SUGEF – Costa Rica**).'),
  bullet('Coordiné **equipos multidisciplinarios** bajo Scrum, incluyendo la **gestión del presupuesto** de los proyectos.'),
  bullet('Lideré la **migración a la nube** de sistemas críticos (facturador digital y aplicaciones core).'),
  bullet('Implementé microservicios con Spring Boot, Docker, AWS y GCP; supervisé riesgos de seguridad bajo **OWASP y Fortify**.'),

  ...roleHeader('EQUIFAX', 'San Salvador, El Salvador', 'Analista Programador', 'May 2017 – Ago 2020'),
  bullet('Elaboré análisis y diseño de arquitectura (UML: casos de uso, componentes, secuencia, objetos) y modelado de BD con PowerDesigner.'),
  bullet('Desarrollé componentes en **Java Spring Cloud y .NET** desplegados en **AWS y GCP**.'),
  bullet('Construí soluciones para banca con Angular, SQL Server, Oracle y PostgreSQL; creé pipelines CI/CD en Jenkins.'),

  ...roleHeader('EQUIFAX', 'San Salvador, El Salvador', 'Analista Programador Full Stack', 'Oct 2013 – Abr 2017'),
  bullet('Desarrollé componentes en Java Spring Cloud y .NET con despliegue en AWS y GCP.'),
  bullet('Migré aplicaciones de servidores **on-premise a AWS y Google Cloud**, **reduciendo costos operativos**.'),
  bullet('Actualicé plataformas a versiones recientes; CI/CD con Jenkins y control de versiones con Git.'),

  heading('Proyectos Destacados'),
  ...projectHeader('Agentes y Asistentes de IA — Banco Cuscatlán', '−30% en tiempos de atención  |  Incremento de ventas autoasistidas'),
  bullet('Asistentes de IA para Contact Center, Agencias, Televentas, Banca Empresas y Riesgos sobre Amazon Bedrock con RAG.'),
  ...projectHeader('Procesador Inteligente de Documentos — Banco Cuscatlán', '+40% de productividad y eficiencia'),
  bullet('Extracción automática de campos clave de documentos escaneados de las áreas de Riesgos y Legal mediante IA.'),
  ...projectHeader('Agente IA de Cobranza Preventiva — Banco Cuscatlán', 'Costo IA $800/mes vs. $1,000–$1,500/mes humano  →  ROI inmediato'),
  bullet('Agente conversacional para gestión de mora preventiva y primeros 30 días de atraso.'),
  ...projectHeader('Plataforma de Administración de Campamentos — Proyecto personal (2026)', null),
  bullet('Aplicación web full-stack con **Java 17, Spring Boot 3, Amazon DynamoDB, JWT/Spring Security y OpenAPI**: inscripciones, finanzas, comisiones y tareas; bot de **WhatsApp** en Node.js y despliegue en **AWS Lightsail + Nginx**.'),

  heading('Habilidades Técnicas'),
  skillsTable([
    ['IA & LLMs', 'Amazon Bedrock (Knowledge Bases, AgentCore), Amazon Q Business, Strands Agents, LangChain, LangGraph, LlamaIndex, RAG, Embeddings, pgvector, Textract, Spring AI, Python (boto3, openai, transformers)'],
    ['Modelos', 'Claude Sonnet / Opus, GPT-4o, Gemini Pro, Llama 3, Mistral, Amazon Titan'],
    ['Lenguajes & Frameworks', 'Java (Spring Boot, Spring Cloud, Spring Security, Quarkus), Python, .NET, Angular, ExtJS, Thymeleaf'],
    ['Cloud & DevOps', 'AWS (IAM, S3, API Gateway, Cognito, DynamoDB, Athena, EC2, EKS, VPC, Lambda, CloudWatch), GCP, Docker, Kubernetes, Jenkins, GitHub, Bitbucket, Datadog'],
    ['Mensajería & Caché', 'Kafka, RabbitMQ, Redis'],
    ['Bases de Datos', 'Oracle, PostgreSQL, SQL Server, Sybase, MongoDB, DynamoDB'],
    ['Arquitectura', 'Microservicios, Hexagonal, SAGA, Strangler Fig, Anti-Corruption Layer, API Gateway, Correlation ID, Distributed Tracing, ADRs, C4 Model'],
    ['Seguridad', 'OAuth 2.0, OIDC, JWT, mTLS, IAM, KMS, Secrets Manager, OWASP Top 10, Fortify, SonarQube'],
    ['Desarrollo asistido por IA', 'GitHub Copilot, Cursor, Amazon Kiro, Claude, Gemini'],
    ['Gestión & Automatización', 'Scrum, Jira (JQL), Confluence, ServiceNow, ServiceDesk, Power Automate, SharePoint'],
    ['Liderazgo', 'Dirección de equipos, gestión de stakeholders, negociación, gestión de presupuesto, análisis de requisitos'],
  ]),

  heading('Educación'),
  ...roleHeader('Universidad de El Salvador', 'San Salvador', 'Ingeniería de Sistemas Informáticos (5.º año cursado)', ''),
  ...roleHeader('Instituto Nacional Benjamín Estrada Valiente', '', 'Bachillerato Técnico General', ''),

  heading('Certificaciones y Formación Continua'),
  bullet('**Scrum Master Certified (SMC)** — SCRUMstudy (Ago 2020)'),
  bullet('**Scrum Foundation Professional Certificate (SFPC)** — CertiProf (Ago 2020)'),
  bullet('IA Generativa en AWS — Mitocode Network (Feb 2026)'),
  bullet('AWS Certified AI Practitioner (programa de preparación) — Mitocode Network (Oct 2025)'),
  bullet('IA para Developers  |  Spring AI Developer — Mitocode Network (Oct 2025)'),
  bullet('AWS Cloud Practitioner (programa de preparación) — Mitocode Network (Sep 2025)'),
  bullet('Scrum Master — Hightech (Feb 2020)'),
  bullet('Spring Boot & Spring Cloud  |  Metodología de Microservicios — Hightech (Jul 2018)'),
  bullet('Desarrollo de Software Seguro — OWASP Top 10 (Java) — SYNTEPRO (Mar 2018)'),
  bullet('Java Enterprise Edition (JEE) — Creativa Consultores (Jun 2013)'),

  heading('Idiomas'),
  para('**Español:** nativo   •   **Inglés:** [indicar nivel, p. ej. B1/B2 – lectura técnica avanzada]', { align: AlignmentType.LEFT }),

  heading('Referencias'),
  bullet('**Hugo Barrientos** — CTO, Propi — (503) 7923-4643'),
  bullet('**Francisco Campos** — Analytics Delivery, Equifax — (503) 7877-9021'),
  bullet('**Yesenia Lazo** — Site Reliability Engineering, Equifax — (503) 7877-9021 [verificar: es el mismo número de Francisco]'),
]);

// =====================================================================
// INTERNATIONAL VERSION (ENGLISH) – ATS-friendly, remote-ready
// =====================================================================
const intl = buildDoc('Resume Roberto Cesar Recinos Flores - International', [
  ...header(
    'ROBERTO CÉSAR RECINOS FLORES',
    'AI Engineering Lead  |  AWS Cloud & Generative AI  |  Java · Python',
    'San Salvador, El Salvador (UTC-6, CST)  •  Open to Remote / Relocation  •  +503 7607-5221  •  roberto0590@hotmail.com',
    [GITHUB, LINKEDIN, ['Certificates', CERTS_URL]],
  ),

  heading('Professional Summary'),
  para('Technical leader with **12+ years** building mission-critical software for **banking and financial services** (Banco Cuscatlán, Equifax). I design and ship **production-grade Generative AI solutions on AWS** — LLM agents, RAG pipelines and intelligent document processing on **Amazon Bedrock** — and scalable **Java / Spring Boot microservices**. Track record of measurable business impact: **30% reduction in customer service time**, **40% productivity increase**, and AI agents with **immediate positive ROI**. Experienced leading cross-functional Scrum teams across Central America under strict regulatory frameworks, working seamlessly in **US time zones**.'),

  heading('Core Competencies'),
  competencyGrid([
    'Generative AI & LLM Agents', 'Amazon Bedrock · RAG', 'AWS Solutions Architecture',
    'Java / Spring Boot Microservices', 'Hexagonal Architecture · DDD', 'DevSecOps · CI/CD',
    'Engineering Leadership', 'FinTech & Compliance', 'Process Automation',
  ]),

  heading('Key Achievements'),
  bullet('Cut **customer service handling time by 30%** with AI assistants for Contact Center, Branches, Telesales, Corporate Banking and Risk.'),
  bullet('Boosted **Risk & Legal team productivity by 40%** through AI-powered extraction of key fields from scanned documents.'),
  bullet('Delivered a **preventive collections AI agent** costing **$800/month vs. $1,000–$1,500/month per human agent** — immediate ROI.'),
  bullet('Led **cloud migration of core and critical applications** from on-premise to AWS and GCP, lowering operating costs.'),
  bullet('Managed **regional, regulated projects** for Costa Rica\'s banking regulator (**SUGEF**) including budget ownership.'),

  heading('Professional Experience'),
  ...roleHeader('BANCO CUSCATLÁN — Leading bank in El Salvador', 'Santa Tecla, El Salvador', 'Team Lead, AWS & AI Engineering', 'Jan 2025 – Present'),
  bullet('Lead the engineering team delivering **Generative AI and AWS cloud solutions** for digital banking.'),
  bullet('Architect and build **LLM-based agents in Python on Amazon Bedrock** (Knowledge Bases, AgentCore, Strands Agents).'),
  bullet('Design **RAG pipelines**, reasoning chains and prompt engineering with **LangChain** and Bedrock.'),
  bullet('Own AWS architecture: IAM, S3, API Gateway, Cognito, DynamoDB, Athena, EC2, EKS, VPC, Lambda, CloudWatch.'),
  bullet('Develop banking services with **Java (Spring Boot, Spring Cloud, Spring Security), Quarkus**, .NET and Angular using **hexagonal architecture** and AOP.'),
  bullet('Run **Jenkins CI/CD** with **SonarQube** quality gates and **Fortify** security scanning.'),
  bullet('Automate business workflows with Power Automate and SharePoint; drive Agile delivery with Scrum, Jira (JQL), Confluence, ServiceNow.'),

  ...roleHeader('BANCO CUSCATLÁN', 'Santa Tecla, El Salvador', 'Team Lead', 'Jul 2024 – Dec 2024'),
  bullet('Led development of **AWS microservices for online banking and the bank\'s e-commerce store**.'),
  bullet('Stack: Java, Angular, Python, Docker, Kubernetes, PostgreSQL, Sybase, SQL Server.'),
  bullet('Standardized technical documentation in Confluence and Agile tracking in Jira.'),

  ...roleHeader('EQUIFAX — Global data & analytics company', 'San Salvador, El Salvador', 'Team Lead', 'Sep 2020 – May 2024'),
  bullet('Managed **high-impact regional projects** under regulatory compliance (**SUGEF – Costa Rica**).'),
  bullet('Led **cross-functional Scrum teams** and managed project budgets.'),
  bullet('Drove **cloud migration** of critical systems (digital invoicing platform and core applications).'),
  bullet('Built microservices with Spring Boot, Docker, AWS and GCP; oversaw security risk under **OWASP and Fortify** standards.'),

  ...roleHeader('EQUIFAX', 'San Salvador, El Salvador', 'Software Analyst / Developer', 'May 2017 – Aug 2020'),
  bullet('Produced analysis and architecture design (UML use cases, component, sequence and object diagrams) and database modeling with PowerDesigner.'),
  bullet('Developed **Java Spring Cloud and .NET** components deployed on **AWS and GCP**.'),
  bullet('Built financial solutions with Angular, SQL Server, Oracle and PostgreSQL; created Jenkins CI/CD pipelines.'),

  ...roleHeader('EQUIFAX', 'San Salvador, El Salvador', 'Full Stack Developer', 'Oct 2013 – Apr 2017'),
  bullet('Developed Java Spring Cloud and .NET components deployed to AWS and GCP.'),
  bullet('Migrated on-premise applications to **AWS and Google Cloud**, **reducing operating costs**.'),
  bullet('Upgraded legacy platforms; CI/CD with Jenkins and version control with Git.'),

  heading('Selected Projects'),
  ...projectHeader('AI Agents & Assistants — Banco Cuscatlán', '−30% handling time  |  Higher self-service sales'),
  bullet('AI assistants for Contact Center, Branches, Telesales, Corporate Banking and Risk built on Amazon Bedrock with RAG.'),
  ...projectHeader('Intelligent Document Processing — Banco Cuscatlán', '+40% productivity'),
  bullet('Automated extraction of key fields from scanned Risk and Legal documents using AI.'),
  ...projectHeader('Preventive Collections AI Agent — Banco Cuscatlán', 'AI $800/mo vs. human $1,000–$1,500/mo  →  immediate ROI'),
  bullet('Conversational agent handling early-stage delinquency (first 30 days past due).'),
  ...projectHeader('Camp Management Platform — Personal project (2026)', null),
  bullet('Full-stack web app with **Java 17, Spring Boot 3, Amazon DynamoDB, JWT / Spring Security and OpenAPI** (registrations, finance, committees, tasks), a Node.js **WhatsApp bot**, deployed on **AWS Lightsail + Nginx**.'),

  heading('Technical Skills'),
  skillsTable([
    ['AI & LLMs', 'Amazon Bedrock (Knowledge Bases, AgentCore), Amazon Q Business, Strands Agents, LangChain, LangGraph, LlamaIndex, RAG, Embeddings, pgvector, Textract, Spring AI, Python (boto3, openai, transformers)'],
    ['Models', 'Claude Sonnet / Opus, GPT-4o, Gemini Pro, Llama 3, Mistral, Amazon Titan'],
    ['Languages & Frameworks', 'Java (Spring Boot, Spring Cloud, Spring Security, Quarkus), Python, .NET, Angular, ExtJS, Thymeleaf'],
    ['Cloud & DevOps', 'AWS (IAM, S3, API Gateway, Cognito, DynamoDB, Athena, EC2, EKS, VPC, Lambda, CloudWatch), GCP, Docker, Kubernetes, Jenkins, GitHub, Bitbucket, Datadog'],
    ['Messaging & Cache', 'Kafka, RabbitMQ, Redis'],
    ['Databases', 'Oracle, PostgreSQL, SQL Server, Sybase, MongoDB, DynamoDB'],
    ['Architecture', 'Microservices, Hexagonal, SAGA, Strangler Fig, Anti-Corruption Layer, API Gateway, Correlation ID, Distributed Tracing, ADRs, C4 Model'],
    ['Security', 'OAuth 2.0, OIDC, JWT, mTLS, IAM, KMS, Secrets Manager, OWASP Top 10, Fortify, SonarQube'],
    ['AI-Assisted Dev', 'GitHub Copilot, Cursor, Amazon Kiro, Claude, Gemini'],
    ['Delivery & Tools', 'Scrum, Jira (JQL), Confluence, ServiceNow, Power Automate, SharePoint'],
  ]),

  heading('Education'),
  ...roleHeader('University of El Salvador', 'San Salvador', 'Computer Systems Engineering (5th year completed)', ''),

  heading('Certifications & Training'),
  bullet('**Scrum Master Certified (SMC)** — SCRUMstudy (2020)'),
  bullet('**Scrum Foundation Professional Certificate (SFPC)** — CertiProf (2020)'),
  bullet('Generative AI on AWS — Mitocode Network (2026)'),
  bullet('AWS Certified AI Practitioner — Prep Program, Mitocode Network (2025)'),
  bullet('AI for Developers  |  Spring AI Developer — Mitocode Network (2025)'),
  bullet('AWS Cloud Practitioner — Prep Program, Mitocode Network (2025)'),
  bullet('Secure Software Development — OWASP Top 10 (Java) — SYNTEPRO (2018)'),
  bullet('Spring Boot & Spring Cloud  |  Microservices Methodology — Hightech (2018)'),

  heading('Languages'),
  para('**Spanish:** Native   •   **English:** [Professional working proficiency – B2]', { align: AlignmentType.LEFT }),

  para('References available upon request.', { italics: true, color: GRAY, align: AlignmentType.CENTER }),
]);

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, 'CV_Roberto_Recinos_ElSalvador_ES.docx'), await Packer.toBuffer(local));
fs.writeFileSync(path.join(OUT_DIR, 'Resume_Roberto_Recinos_International_EN.docx'), await Packer.toBuffer(intl));
console.log('OK ->', OUT_DIR);

