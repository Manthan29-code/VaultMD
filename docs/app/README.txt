Android APKs are distributed through GitHub Releases because they are
too large to store with the documentation site.

The download buttons on the landing page find the latest release APK
through the GitHub Releases API and start its download. If the lookup
fails, the button opens the latest release page instead:

    https://github.com/Manthan29-code/VaultMD/releases/latest

Release APK filenames include the version number, so the buttons look
up the current APK asset instead of linking to a version-specific URL.
