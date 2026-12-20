// npm run dev : démarre Docker Desktop si besoin, la plateforme (dépôt backend voisin),
// puis ng serve. Le backend s'arrête à part : docker compose stop, dans son dossier.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const backend = process.env.MMT_BACKEND ?? resolve(racine, '..', 'myMarketerTeam-backend');
const dockerDesktop = 'C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe';

const etape = (texte) => console.log(`\n== ${texte}`);
const dockerPret = () => spawnSync('docker', ['info'], { stdio: 'ignore' }).status === 0;
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

function arreter(message) {
  console.error(`\n${message}`);
  process.exit(1);
}

if (!existsSync(resolve(backend, 'compose.yaml'))) {
  arreter(`Plateforme introuvable dans ${backend} (variable MMT_BACKEND pour un autre dossier).`);
}

etape('1/3 Docker');
if (!dockerPret()) {
  if (process.platform === 'win32' && existsSync(dockerDesktop)) {
    console.log('Démarrage de Docker Desktop…');
    spawn(dockerDesktop, [], { detached: true, stdio: 'ignore' }).unref();
  } else {
    console.log('Docker ne répond pas : démarrez-le.');
  }
  // Jusqu'à 3 minutes.
  for (let i = 0; i < 90 && !dockerPret(); i++) await attendre(2000);
  if (!dockerPret()) arreter('Docker ne répond toujours pas après 3 minutes.');
}
console.log('Docker prêt.');

etape('2/3 Plateforme (API, bases, workers…)');
const compose = spawnSync('docker', ['compose', 'up', '-d', '--wait'], { cwd: backend, stdio: 'inherit' });
if (compose.status !== 0) {
  arreter('La plateforme n’a pas démarré. Si Docker signale une erreur 500, vérifiez l’espace libre sur le disque.');
}

etape('3/3 Frontend : ng serve (adresse affichée ci-dessous)');
const ng = spawn('npx', ['ng', 'serve', ...process.argv.slice(2)], { cwd: racine, stdio: 'inherit', shell: true });
ng.on('exit', (code) => process.exit(code ?? 0));
