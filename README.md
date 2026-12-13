# Allarme

Allarme per Home Assistant: un'integrazione di allarme **basata su [Alarmo](https://github.com/nielsfaber/alarmo)** di Niels Faber, con un pannello di configurazione rifatto in stile Home Assistant.

Allarme è un progetto separato e indipendente: si installa **accanto ad Alarmo** senza conflitti (dominio `allarme`, dati in `.storage/allarme.storage`, pannello, servizi, eventi, azioni delle notifiche e argomenti MQTT con nomi propri).

> Stato: in sviluppo (versione 0.x). Non usarlo ancora come unico allarme di casa.

## Installazione (HACS)
1. HACS → menu ⋮ → *Archivi digitali personalizzati* → aggiungi `https://github.com/albertolivetti/allarme-homeassistant`, categoria *Integrazione*.
2. Installa **Allarme** e riavvia Home Assistant.
3. *Impostazioni → Dispositivi e servizi → Aggiungi integrazione → Allarme*.

Nella barra laterale compare la voce **Allarme**.

## Differenze di nomi rispetto ad Alarmo
| | Alarmo | Allarme |
|---|---|---|
| Dominio | `alarmo` | `allarme` |
| Servizi | `alarmo.arm`, `alarmo.disarm`, … | `allarme.arm`, `allarme.disarm`, … |
| Eventi | `alarmo_*` | `allarme_*` |
| Azioni delle notifiche | `ALARMO_*` | `ALLARME_*` |
| Argomenti MQTT | `alarmo/...` | `allarme/...` |

Per il funzionamento (aree, modalità, sensori, utenti, automazioni) vale la [documentazione di Alarmo](https://github.com/nielsfaber/alarmo#readme), sostituendo i nomi come nella tabella.

## Sviluppo
Vedi [DEVELOPMENT.md](DEVELOPMENT.md). Pannello: `custom_components/allarme/frontend` (`npm install`, `npm run build`).

## Licenza
Apache-2.0, vedi [LICENSE](LICENSE) e [NOTICE](NOTICE). Allarme è basato su Alarmo; il nome e il marchio "Alarmo" restano del suo autore.
