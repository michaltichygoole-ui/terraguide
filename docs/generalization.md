# Generalizace mapy

Změnou poloměru se mění rozložení značek i hustota popisků. Pro rušné centrum vyberte nižší hustotu nebo menší výřez. Při tisku můžete ponechat v přehledu čísla a na další stránku přidat detail.

1. [Výběr míst](ranking.md) zohledňuje měřítko, délky názvů, velikost symbolů, počet míst a uživatelské preference. Zajímavosti a služby mají oddělené limity.
2. [Rozmístění](cartography.md#layout-rules) rezervuje prostor pro ovládání a měřítko. Když se značky překrývají, hledá volné místo v okolí a posunutou značku spojí s původním bodem.
3. Dlouhé názvy může vykreslovač zalomit nebo ponechat v seznamu. Ve velmi hustém výřezu se některé symboly nemusí vejít. Přiblížení umožní prohlédnout menší oblast.
4. [Tisk](exchange.md#trips-and-printed-guides-in-02) používá fyzický rozměr stránky pro rozložení. Vyšší DPI zjemní obraz. Rozložení se přepočítá při změně formátu papíru.

Při úpravě algoritmu spusťte `npm test -- tests/cartography.test.ts tests/print.test.ts` a prohlédněte ukázku Prahy se službami a denní mapy Říma. Kontrolujte především čísla, délky popisků a čitelnost legendy.
