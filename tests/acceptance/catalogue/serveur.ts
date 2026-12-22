// Faux catalogue BnF : rejoue de vraies réponses enregistrées, pour tester sans réseau.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const lire = (nom: string) => readFileSync(new URL(`./${nom}.xml`, import.meta.url), 'utf8');
const VIDE = `<?xml version="1.0" encoding="UTF-8"?><srw:searchRetrieveResponse xmlns:srw="http://www.loc.gov/zing/srw/"><srw:version>1.2</srw:version><srw:numberOfRecords>0</srw:numberOfRecords><srw:records></srw:records></srw:searchRetrieveResponse>`;

createServer((requete, reponse) => {
  const url = new URL(requete.url ?? '/', 'http://localhost');
  if (url.pathname !== '/api/SRU') return void reponse.end('ok');

  const recherche = (url.searchParams.get('query') ?? '').toLowerCase();
  const compacte = recherche.replaceAll('-', '');
  if (compacte.includes('9780000000019')) return void reponse.writeHead(503).end();

  let xml = VIDE;
  if (compacte.includes('9782723488525')) xml = lire('isbn-9782723488525');
  // La notice de 1971 ne porte que l'ancien ISBN à 10 chiffres : comme à la BnF,
  // seule une recherche approchée la trouve à partir du code-barres.
  else if (compacte.includes('2070360024') && (recherche.includes('fuzzyisbn') || !compacte.includes('9782070360024')))
    xml = lire('isbn-9782070360024');
  else if (recherche.includes('blacksad') && Number(url.searchParams.get('startRecord') ?? 1) === 1)
    xml = lire('serie-blacksad');
  reponse.writeHead(200, { 'content-type': 'text/xml; charset=utf-8' }).end(xml);
}).listen(8788);
