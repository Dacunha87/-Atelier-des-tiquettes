# Atelier des étiquettes

Application web statique pour créer des étiquettes de crèche et des planches de photos au format 35 × 45 mm. Elle fonctionne sans installation ni base de données.

## Mettre en ligne sur GitHub Pages

1. Décompressez cette archive.
2. Créez un dépôt GitHub, par exemple `atelier-etiquettes`.
3. Ajoutez les fichiers extraits à la racine de la branche `main`. La racine doit contenir `index.html`. N’ajoutez pas le fichier ZIP ni un dossier parent.
4. Ouvrez **Settings → Pages**. Sous **Build and deployment**, choisissez **Deploy from a branch**, puis **main** et **/(root)**. Cliquez sur **Save**.
5. Retrouvez l’adresse publiée sous **Settings → Pages**. Pour un dépôt personnel, elle prend normalement la forme `https://VOTRE-COMPTE.github.io/atelier-etiquettes/`.

GitHub Pages standard publie un site accessible au public. Un dépôt privé ne rend pas automatiquement le site privé. L’accès à Pages depuis un dépôt privé et la publication avec contrôle d’accès dépendent de l’abonnement et du type de compte.

## Données et utilisation

L’archive contient le code et les deux pictogrammes intégrés. Le classeur Excel, les prénoms et les photos importées ne font pas partie de l’archive. L’application traite les fichiers dans votre navigateur. La planche en cours ne se synchronise pas entre les appareils. Vous pouvez la conserver en PDF.

Sur un smartphone compatible, **Photos passeport → Prendre une photo** utilise le sélecteur de capture du téléphone. Pour l’impression des formats en millimètres, choisissez A4 et une échelle de 100 %.

## Essai local

Depuis le dossier extrait, lancez `python -m http.server 8000`, puis ouvrez `http://localhost:8000`. Servez l’application avec HTTP ou HTTPS pour charger les modules JavaScript.

## Documentation

- https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
- https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
