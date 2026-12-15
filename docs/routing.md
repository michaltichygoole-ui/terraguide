# Pěší trasy

Pro výpočet používá TerraGuide jednu staženou síť cest OpenStreetMap. [Dijkstrův algoritmus](../src/route.ts) respektuje orientaci hran a volitelné vynechání schodů či některých obtížných úseků. Vypočtenou linii tvoří jen propojené úseky sítě. Přiblížení ke vstupu do areálu se odhaduje zvlášť.

| Údaj | Jak jej číst |
| --- | --- |
| Odhad po síti | Délka cesty s odhadem přístupu od zadaných souřadnic. Nástup na síť může být jinde než skutečný vchod. |
| Vzdušnou čarou | Geometrická vzdálenost. Průchodnost a limit chůze nelze ověřit. |
| Odbočka z trasy | Odhad cesty tam a zpět od vybraných bodů trasy po obousměrných hranách. |
| GPX | Souřadnice vypočtených úseků. Mezery zůstávají oddělené. |

Bez údajů o povrchu, uzavírkách, sklonu či překážkách není možné garantovat bezbariérovost. Chybějící spojení může být způsobeno také hranicí regionu. Pro rozšíření dat zkontrolujte [zdroje a postup sestavení](mobility.md), [limity přiřazení k síti](itineraries.md#how-the-calculation-works) a [offline balíček](offline.md).
