import { homedir, tmpdir } from 'node:os';
import { realpathSync } from 'node:fs';

// Kürzt Pfade dieses Rechners in Berichtstexten: Arbeitsbereich → `.`,
// Temp-Ordner → `$TMPDIR`, Heimatverzeichnis → `~`. So steht in einem geteilten
// Bericht weder der Benutzername noch der macOS-Temp-Pfad.
// macOS nennt denselben Ordner /var/… und /private/var/…, deshalb zählt je Ordner
// auch der aufgelöste Pfad.
export function pathShortener({ dir = null, tmp = tmpdir(), home = process.env.HOME || homedir() } = {}) {
  const rules = [];
  for (const [folder, short] of [[dir, '.'], [tmp, '$TMPDIR'], [home, '~']]) {
    if (!folder) continue;
    for (const f of new Set([folder, realPath(folder)])) {
      const clean = f.replace(/[\\/]+$/, '');
      if (clean) rules.push([clean, short]);
    }
  }
  rules.sort((a, b) => b[0].length - a[0].length); // der längste (genaueste) Pfad zuerst
  // Nur ganze Ordnernamen: /Users/st trifft nicht /Users/stefan, /tmp nicht /var/tmp.
  const patterns = rules.map(([p, short]) => [new RegExp(`(?<![\\w.-])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'g'), short]);
  return (text) => patterns.reduce((s, [re, short]) => s.replace(re, () => short), String(text));
}

function realPath(p) { try { return realpathSync(p); } catch { return p; } }
