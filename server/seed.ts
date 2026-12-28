import { db } from './db.ts';

export function seedIfEmpty(): void {
  const now = new Date().toISOString();

  // Semesters, UEs, notes, and documents intentionally start empty so users
  // define their own curriculum without default entries being auto-created.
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
