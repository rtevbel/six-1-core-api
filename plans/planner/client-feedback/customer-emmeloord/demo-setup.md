# Emmeloord client demo — data setup

**Sources:** client PDFs (Actuele planning 2608267 + Nieuwbouw KDV Espelerweg gew. 23 sep 2026)

## Apply (order)

```bash
mysql … < db/seed_client_deboer_emmeloord_demo_data.sql
mysql … < db/seed_planner_deboer_espelerweg_draft.sql
```

Second script prints `planner_url`, `requirement_id`, `scenario_id`.

## Login

| Field | Value |
|-------|--------|
| Workspace | De Boer bouw & ontwikkeling |
| Email | `deboer.admin@deboer.demo` |
| Password | `DemoPass123!` |
| Scenario | **Espelerweg Baseline Draft** (keep **draft**) |
| Requirement | Espelerweg Construction Plan |
| Project | Nieuwbouw KDV Espelerweg te Emmeloord |
| Range | Week scale · **Jan–Oct 2027** |

## What was seeded

- Company + 4 users (admin, site, structure, finish) + 3 teams + people/equipment resources  
- 1 project with order `2608267` / work `IK00073394/400/404`  
- ~23 WBS/delivery tasks (Dutch names from the Gantt)  
- Planned bars on the board; **Installatiewerk E/W** left **unplanned** (To schedule)  
- Manage partners: Heibedrijf, Staalconstructie, E/W installateur, Metselaar, Dakdekker  
- Manage materials: 680 / 665 / 115 m² floor packages (weeks 5 / 8 / 10)

## Today (~half Planner)

1. Open printed `planner_url` (or pick scenario in UI).  
2. Show project Gantt — they should recognise WBS names.  
3. Click **Staalconstructie** or **Bouwplaatsinrichting** → Open drawer → Ready +10% / Capacity check.  
4. Point at supplier delivery bars (680/665/115 m²) and Logistics phase.  
5. Mention To schedule = E/W install still to place.  
6. Stop — Friday: Manage partners, Make final, sharing story.
