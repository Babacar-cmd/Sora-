import { db, getSetting, setSetting } from './db.ts';

export function seedIfEmpty(): void {
  const semCountRow = db.prepare('SELECT COUNT(*) as c FROM semesters').get() as { c: number };
  const semestersSeeded = getSetting('semesters_seeded') === '1';
  const now = new Date().toISOString();

  if (semCountRow.c > 0 && !semestersSeeded) {
    setSetting('semesters_seeded', '1');
  }

  if (!semestersSeeded && semCountRow.c === 0) {
    const insertSem = db.prepare(
      `INSERT INTO semesters (code, title, academic_year, description, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    const s1 = Number(
      insertSem.run(
        'S1',
        'Semestre 1 — Fondamentaux & Architecture',
        '2026-2027',
        'Conception logicielle, modélisation avancée des données et ingénierie des exigences.',
        1,
        now
      ).lastInsertRowid
    );
    const s2 = Number(
      insertSem.run(
        'S2',
        'Semestre 2 — Systèmes, Sécurité & Recherche',
        '2026-2027',
        'Architectures distribuées, cybersécurité applicative et préparation méthodologique du mémoire.',
        2,
        now
      ).lastInsertRowid
    );

    const insertUe = db.prepare(
      `INSERT INTO ues (semester_id, code, title, professor, credits, description, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const ue101 = Number(
      insertUe.run(
        s1,
        'UE-101',
        'Architecture Logicielle & Design Patterns',
        'Pr. Claire Delacroix',
        6,
        'Principes SOLID, architecture hexagonale, DDD et patrons de conception modernes.',
        1,
        now
      ).lastInsertRowid
    );
    const ue102 = Number(
      insertUe.run(
        s1,
        'UE-102',
        'Bases de Données & SQLite / SQL Avancé',
        'Dr. Karim Benali',
        5,
        'Indexation B-Tree, transactions ACID, mode WAL et optimisation de requêtes.',
        2,
        now
      ).lastInsertRowid
    );
    const ue103 = Number(
      insertUe.run(
        s1,
        'UE-103',
        'Génie des Exigences & Qualité',
        'Mme. Hélène Moreau',
        4,
        'Spécifications fonctionnelles, tests automatisés et intégration continue.',
        3,
        now
      ).lastInsertRowid
    );

    const ue201 = Number(
      insertUe.run(
        s2,
        'UE-201',
        'Systèmes Distribués & Déploiement Cloud',
        'Pr. Marc-Antoine Lefèvre',
        6,
        'API REST, files de messages, scalabilité horizontale et déploiement serverless.',
        1,
        now
      ).lastInsertRowid
    );
    const ue202 = Number(
      insertUe.run(
        s2,
        'UE-202',
        'Sécurité des Applications Web',
        'Dr. Amina Diop',
        5,
        'OWASP Top 10, hachage sécurisé, protection XSS/CSRF et gestion des sessions.',
        2,
        now
      ).lastInsertRowid
    );
    const ue203 = Number(
      insertUe.run(
        s2,
        'UE-203',
        'Méthodologie de Recherche & Rédaction',
        'Pr. Olivier Laurent',
        4,
        'Revue de littérature, formulation de problématique et structuration académique.',
        3,
        now
      ).lastInsertRowid
    );

    const insertNote = db.prepare(
      `INSERT INTO notes (ue_id, title, content, is_pinned, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    );

    insertNote.run(
      ue101,
      'CM1 — Principes SOLID & Architecture Hexagonale',
      `# Principes SOLID & Architecture Hexagonale

L'objectif central d'une architecture propre est de **protéger le domaine métier** des détails d'infrastructure (framework HTTP, moteur de base de données, services tiers).

## Les 5 principes SOLID

1. **S — Single Responsibility** : une classe ou un module n'a qu'une seule raison de changer.
2. **O — Open / Closed** : ouvert à l'extension, fermé à la modification.
3. **L — Liskov Substitution** : une implémentation doit respecter le contrat de son abstraction.
4. **I — Interface Segregation** : préférer plusieurs interfaces fines à une interface monolithique.
5. **D — Dependency Inversion** : dépendre des abstractions, jamais des implémentations concrètes.

## Ports et Adaptateurs

> Le domaine ne connaît ni HTTP, ni SQL. Il expose des **ports** (interfaces) que les adaptateurs externes implémentent.

\`\`\`ts
interface NoteRepository {
  findByUe(ueId: number): Promise<Note[]>;
  save(note: Note): Promise<Note>;
}
\`\`\`

### Points à retenir pour l'examen

- Distinguer **entité** (identité stable) et **objet-valeur** (immuable, comparé par ses attributs).
- Maintenir une séparation nette entre contrôleur, cas d'usage et dépôt de persistance.
- Toujours documenter les décisions structurantes sous forme d'ADR (*Architecture Decision Record*).`,
      1,
      now,
      now
    );

    insertNote.run(
      ue101,
      'TD2 — Stratégie de découpage en modules',
      `# Découpage modulaire d'une application SaaS

Lors de la refonte d'un monolithe académique, on privilégie d'abord un **monolithe modulaire** avant d'envisager des microservices.

| Critère | Monolithe modulaire | Microservices |
| --- | --- | --- |
| Complexité opérationnelle | Faible | Élevée |
| Cohérence transactionnelle | Native (ACID) | Éventuelle (Saga) |
| Latence inter-modules | Négligeable | Réseau |
| Adapté à une petite équipe | Oui | Rarement |

### Checklist d'évaluation

- Vérifier qu'aucun module n'accède directement aux tables d'un autre module.
- Définir des contrats explicites (types TypeScript ou DTO stricts).
- Mettre en place des tests d'intégration autour des frontières clés.`,
      0,
      now,
      now
    );

    insertNote.run(
      ue102,
      'CM3 — Optimisation SQLite en mode WAL',
      `# SQLite en production légère : mode WAL & indexation

SQLite est un moteur embarqué remarquablement rapide pour les applications à lecture dominante et à déploiement simple.

## Configuration recommandée

\`\`\`sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA synchronous = NORMAL;
\`\`\`

Le mode **WAL (Write-Ahead Logging)** permet aux lecteurs et à un écrivain unique de travailler simultanément sans blocage mutuel.

## Bonnes pratiques d'indexation

- Indexer systématiquement les **clés étrangères** (\`ue_id\`, \`semester_id\`).
- Utiliser \`EXPLAIN QUERY PLAN\` pour détecter les balayages complets de table (*SCAN*).
- Préférer systématiquement les **requêtes préparées paramétrées** pour la sécurité et la performance.`,
      1,
      now,
      now
    );

    insertNote.run(
      ue103,
      'Atelier — Rédiger des critères d’acceptation mesurables',
      `# Critères d'acceptation & qualité logicielle

Une exigence bien formulée doit être **testable**, **non ambiguë** et **orientée utilisateur**.

## Format Gherkin (Étant donné / Quand / Alors)

- **Étant donné** que je suis connecté à Sora+ et que j'ouvre l'UE-101,
- **Quand** j'enregistre une nouvelle note de cours,
- **Alors** la note apparaît immédiatement en tête de liste et persiste après rechargement.

## Indicateurs suivis

- Couverture fonctionnelle des parcours critiques.
- Temps moyen de lecture / ouverture d'un document.
- Absence de régression sur les formulaires d'édition.`,
      0,
      now,
      now
    );

    insertNote.run(
      ue201,
      'CM1 — Déploiement moderne : Frontend statique & API',
      `# Architecture de déploiement découplée

Pour un déploiement rapide et fiable sur des plateformes cloud comme **Vercel**, on sépare nettement :

1. **La couche de présentation** : application React compilée avec Vite (\`dist/\`), servie via CDN mondial.
2. **La couche API** : fonctions serverless ou serveur Node/Express / Laravel exposant des endpoints JSON stricts.
3. **La couche de persistance** : SQLite local en développement, ou SQLite distribué (Turso / LibSQL) / PostgreSQL en serverless.

> Attention : sur un hébergement serverless éphémère, le système de fichiers local est temporaire. Penser à une sauvegarde périodique ou une base distante pour la production.`,
      1,
      now,
      now
    );

    insertNote.run(
      ue202,
      'Fiche de synthèse — Authentification par mot de passe unique',
      `# Sécuriser un espace personnel protégé par mot de passe

Même pour un outil mono-utilisateur, la protection d'accès repose sur quatre piliers indispensables :

- **Hachage lent avec sel aléatoire** (\`scrypt\` ou \`bcrypt\`) — jamais de SHA-256 brut ni de texte en clair.
- **Comparaison à temps constant** (\`crypto.timingSafeEqual\`) pour empêcher les attaques temporelles.
- **Limitation de débit** sur la route de connexion contre le brute-force.
- **Jetons de session aléatoires** stockés hachés côté serveur avec date d'expiration.

### Rappel XSS & URLs dynamiques

- Ne jamais injecter de Markdown ou de HTML brut via \`dangerouslySetInnerHTML\`.
- Autoriser uniquement les schémas \`http:\` et \`https:\` pour les liens externes.`,
      0,
      now,
      now
    );

    insertNote.run(
      ue203,
      'Guide — Construire la problématique du mémoire',
      `# Formuler une problématique solide

Une bonne problématique relie **un constat empirique**, **une tension scientifique ou technique** et **une proposition mesurable**.

## Structure en 3 temps

1. **Contexte** : évolution des outils de gestion documentaire pour les étudiants et chercheurs.
2. **Verrou / Limite actuelle** : fragmentation entre prise de notes, fichiers dispersés et rédaction finale.
3. **Question centrale** : *Comment concevoir un environnement unifié, léger et sécurisé qui améliore la continuité entre la capitalisation des cours et la rédaction du mémoire ?*

## Prochaines étapes

- Finaliser les 12 références bibliographiques clés.
- Valider le plan détaillé avec le directeur de mémoire.
- Rédiger un premier jet de l'introduction avant la fin du mois.`,
      0,
      now,
      now
    );

    const insertDoc = db.prepare(
      `INSERT INTO documents (ue_id, title, doc_type, file_name, stored_name, mime_type, file_size, external_url, description, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    insertDoc.run(
      ue101,
      'Support officiel — Catalogue des Design Patterns (Refactoring Guru)',
      'lien',
      '',
      '',
      '',
      0,
      'https://refactoring.guru/design-patterns',
      'Référence illustrée des patrons de création, structurels et comportementaux.',
      now
    );
    insertDoc.run(
      ue101,
      'Guide pratique — Architecture Hexagonale expliquée',
      'lien',
      '',
      '',
      '',
      0,
      'https://alistair.cockburn.us/hexagonal-architecture/',
      'Article fondateur d’Alistair Cockburn sur les ports et adaptateurs.',
      now
    );
    insertDoc.run(
      ue102,
      'Documentation officielle — Mode WAL SQLite',
      'lien',
      '',
      '',
      '',
      0,
      'https://www.sqlite.org/wal.html',
      'Fonctionnement interne des journaux Write-Ahead Logging et concurrence lecture/écriture.',
      now
    );
    insertDoc.run(
      ue201,
      'Guide de déploiement — Vercel Documentation',
      'lien',
      '',
      '',
      '',
      0,
      'https://vercel.com/docs',
      'Configuration Vite, routage SPA et variables d’environnement.',
      now
    );
    insertDoc.run(
      ue202,
      'OWASP Cheat Sheet — Stockage des mots de passe',
      'lien',
      '',
      '',
      '',
      0,
      'https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html',
      'Recommandations de référence sur scrypt, Argon2id et bcrypt.',
      now
    );
    insertDoc.run(
      ue203,
      'Portail documentaire — Google Scholar',
      'lien',
      '',
      '',
      '',
      0,
      'https://scholar.google.com',
      'Recherche d’articles évalués par les pairs et suivi des citations.',
      now
    );
    setSetting('semesters_seeded', '1');
  }

  const thesisRow = db.prepare('SELECT COUNT(*) as c FROM thesis_meta').get() as { c: number };
  if (thesisRow.c === 0) {
    const defaultDate = new Date();
    defaultDate.setDate(defaultDate.getDate() + 95);
    const defenseDateStr = defaultDate.toISOString().slice(0, 10);

    db.prepare(
      `INSERT INTO thesis_meta
       (id, title, subtitle, student_name, supervisor, institution, defense_date, target_words, abstract, keywords, updated_at)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'Conception d’un environnement unifié de capitalisation des connaissances académiques',
      'De la prise de notes modulaire par unités d’enseignement à la rédaction structurée du mémoire de soutenance',
      'Étudiant(e) Master',
      'Pr. Olivier Laurent',
      'Faculté des Sciences & Technologies',
      defenseDateStr,
      12000,
      'Ce mémoire analyse la fragmentation des supports numériques au cours du cursus universitaire et propose l’architecture de Sora+ : un espace personnel sobre, sécurisé et structuré autour des semestres, des unités d’enseignement et du manuscrit de soutenance.',
      'Gestion des connaissances · Architecture web · SQLite · Expérience utilisateur · Sécurité applicative',
      now
    );

    const insertChapter = db.prepare(
      `INSERT INTO thesis_chapters (number, title, status, target_words, content, jury_notes, sort_order, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    insertChapter.run(
      '00',
      'Introduction générale',
      'révision',
      1500,
      `# Introduction générale

Au fil d'une année universitaire, un étudiant produit et consulte des centaines de notes de cours, supports PDF, liens techniques et références bibliographiques. Pourtant, ces ressources restent fréquemment éparpillées entre plusieurs outils hétérogènes, nuisant à la continuité intellectuelle au moment crucial de la soutenance.

## Problématique retenue

Comment concevoir une application web personnelle, légère et rigoureusement sécurisée, capable d'unifier la gestion documentaire par semestre et l'élaboration progressive du mémoire de fin d'année ?

## Annonce du plan

Le présent mémoire s'articule en trois chapitres principaux : un état de l'art des systèmes de gestion des connaissances personnelles, la conception architecturale et ergonomique de la plateforme Sora+, puis l'évaluation technique et les perspectives d'évolution.`,
      'Prévoir une accroche claire de 45 secondes expliquant le constat de départ vécu au S1.',
      1,
      now
    );

    insertChapter.run(
      '01',
      'État de l’art & analyse des besoins',
      'en_cours',
      3000,
      `# État de l’art & analyse des besoins

Les outils de prise de notes généralistes privilégient soit la liberté totale d'organisation, soit la collaboration massive en équipe. Dans un contexte individuel académique, ces approches imposent souvent une charge de configuration élevée.

## Limites observées

- **Absence de structure universitaire native** : les semestres et Unités d'Enseignement doivent être recréés manuellement.
- **Séparation entre prise de notes et soutenance** : la bibliographie et le suivi du manuscrit exigent souvent des outils externes.
- **Surcharge visuelle** : de nombreuses interfaces détournent l'attention par des widgets secondaires.`,
      'Comparer brièvement Sora+ avec Notion, Obsidian et Zotero dans un tableau synthétique sur la slide 5.',
      2,
      now
    );

    insertChapter.run(
      '02',
      'Architecture technique & design UI/UX',
      'en_cours',
      3500,
      `# Architecture technique & design UI/UX

L'architecture repose sur un découplage net entre une interface réactive et une API REST sécurisée adossée à une base relationnelle SQLite.

## Choix technologiques structurants

- **Frontend** : React avec composants ergonomiques inspirés de Flowbite et typographie hiérarchisée pour la lecture prolongée.
- **Persistance** : base relationnelle SQLite avec intégrité référentielle et requêtes préparées.
- **Sécurité** : authentification par mot de passe unique haché avec sel aléatoire et contrôle strict des téléversements.`,
      'Insister sur la sobriété de l’interface (lecture plein écran) et le modèle relationnel S1/UE/Notes.',
      3,
      now
    );

    insertChapter.run(
      '03',
      'Implémentation, sécurité & résultats',
      'à_faire',
      2500,
      `# Implémentation, sécurité & résultats

Ce chapitre détaille les tests fonctionnels, l'audit de sécurité des routes API et les mesures de fluidité lors de la manipulation de notes longues et de documents PDF.`,
      'Préparer une démonstration fluide en direct : ouverture de note plein écran + export du mémoire.',
      4,
      now
    );

    insertChapter.run(
      '04',
      'Conclusion & perspectives',
      'à_faire',
      1500,
      `# Conclusion & perspectives

Récapitulatif des apports concrets de Sora+ pour le travail académique individuel et pistes d'évolution : synchronisation multi-appareils chiffrée de bout en bout, export LaTeX natif et annotation directe des PDF.`,
      'Ouvrir la discussion sur la pérennité des formats ouverts (Markdown & SQLite).',
      5,
      now
    );

    const insertTask = db.prepare(
      `INSERT INTO thesis_tasks (phase, title, due_date, is_done, created_at)
       VALUES (?, ?, ?, ?, ?)`
    );
    insertTask.run('Rédaction', 'Finaliser la problématique et le plan détaillé avec le tuteur', '', 1, now);
    insertTask.run('Rédaction', 'Rédiger le tableau comparatif de l’état de l’art (Chapitre 01)', '', 0, now);
    insertTask.run('Rédaction', 'Compléter les schémas d’architecture du Chapitre 02', '', 0, now);
    insertTask.run('Relecture', 'Vérifier la cohérence des citations bibliographiques (APA)', '', 0, now);
    insertTask.run('Diaporama', 'Créer 12 diapositives épurées centrées sur la démo Sora+', '', 0, now);
    insertTask.run('Répétition', 'Chronométrer la présentation orale (objectif : 15 minutes)', '', 0, now);

    const insertRef = db.prepare(
      `INSERT INTO thesis_references (citation_key, authors, year, title, venue, url, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    insertRef.run(
      'Bush1945',
      'Bush, V.',
      '1945',
      'As We May Think',
      'The Atlantic Monthly',
      'https://www.theatlantic.com/magazine/archive/1945/07/as-we-may-think/303881/',
      now
    );
    insertRef.run(
      'Nielsen1994',
      'Nielsen, J.',
      '1994',
      'Enhancing the Explanatory Power of Usability Heuristics',
      'Proceedings of ACM CHI',
      'https://www.nngroup.com/articles/ten-usability-heuristics/',
      now
    );
    insertRef.run(
      'Martin2017',
      'Martin, R. C.',
      '2017',
      'Clean Architecture: A Craftsman’s Guide to Software Structure and Design',
      'Prentice Hall',
      'https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html',
      now
    );
    insertRef.run(
      'OWASP2024',
      'OWASP Foundation',
      '2024',
      'Application Security Verification Standard & Password Storage Cheat Sheet',
      'OWASP',
      'https://cheatsheetseries.owasp.org/',
      now
    );
  }
}
