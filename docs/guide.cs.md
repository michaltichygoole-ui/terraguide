# Jak si v TerraGuide připravit mapu na cestu

[Otevřít editor](https://michaltichygoole-ui.github.io/terraguide/) · [Ukázkové mapy a pokrytí](../README.cs.md#ukázkové-mapy-a-pokrytí)

Na počítači najdete **Nastavení** a **Místa** v levém panelu. Na telefonu jsou obě volby dole pod mapou. **Plán výletu**, **Průvodce** a **Moje mapy** na telefonu otevřete z nabídky **Menu** vpravo nahoře.

## Praha na jednu stránku

1. Otevřete [Prahu](https://michaltichygoole-ui.github.io/terraguide/#prague). V poli **Destinace** můžete také zadat název památky, třeba `Karlův most`, nebo zeměpisnou šířku a délku ve tvaru `50.0873, 14.414`. Vyberte výsledek nebo potvrďte zvýrazněnou položku klávesou Enter.
2. Zvolte **Městská mapa**, poloměr **1,5 km** a styl **Klasický**. Nechte zapnuté **Památky a zajímavosti** a **Veřejná doprava**. Městská mapa Prahy zvýrazňuje metro. Pro další dostupné linky přepněte typ mapy na **Veřejná doprava**.
3. Na kartě **Místa** nastavte horní hranici na 10 míst. Kliknutím na číslo v mapě nebo název v seznamu otevřete podrobnosti. U vybraných památek najdete popis a odkaz na zdroj. Vzdálenost k nejbližší dostupné zastávce se měří vzdušnou čarou.
4. Šipkami změňte pořadí míst. Čísla se upraví také v legendě a průvodci. Křížkem místo odeberete a do výběru se může doplnit další. **Obnovit výběr** vrátí automatické řazení a znovu zahrne skryté památky.
5. Otevřete **Náhled**, zkontrolujte čitelnost a zvolte **Stáhnout PDF**. Pro vícestránkovou verzi s detailem mapy a popisy míst otevřete **Průvodce**. Náhled průvodce ukazuje první stránku.

[Mapa Prahy v PDF](../public/examples/prague.pdf) · [Průvodce Prahou v PDF](../public/examples/prague-guide.pdf)

## Jak vybrat a zachovat oblíbená místa

V **Nastavení → Výběr míst** změňte **Turistickou atraktivitu**. Úroveň 5 upřednostní nejvýraznější cíle, úroveň 1 rozšíří výběr. V části **Moje zájmy** můžete kombinovat profily. **Hustota informací → Vlastní** umožní určit horní hranici počtu míst. Při vysoké hustotě může místo názvu zůstat v mapě jen číslo. [Význam značek](cartography.md)

Otevřete památku a rozbalte **TerraGuide Score**. Hodnota od 0 do 100 zohledňuje dostupné údaje i vaše zájmy. Úplnost ukazuje, kolik podkladů je k dispozici. Bez volby **Přísně podle skóre** může editor doplnit i místní tipy pod hranicí. **Připnout** zachová památku ve výběru i pod touto hranicí nebo nad limitem počtu míst. Další kandidáty najdete v **Místa → Další a skrytá místa**. [Výpočet skóre](ranking.md)

## Tři dny v Římě

1. Otevřete [Řím](https://michaltichygoole-ui.github.io/terraguide/#rome). Pokud chcete konkrétní památku navštívit druhý den, otevřete její detail, zvolte **Upravit**, vyplňte **Návštěva (min)** a **Den výletu**, zaškrtněte **Povinná zastávka** a stiskněte **Uložit a připnout**.
2. V **Nastavení** zvolte **Naplánovat výlet**. Vyzkoušejte profil **Romantický výlet**, 3 dny, 8 hodin denně, limit 10 km a rychlost 4 km/h. V části **Čas, zastávky a ubytování** nastavíte přestávku, časovou rezervu a návrat na začátek. Ubytování můžete předem přidat jako vlastní bod a zvolit jako start.
3. Zvolte **Sestavit itinerář**. Plánovač rozdělí návštěvy do 1 až 14 dnů. U **Nezařazených míst** zkontrolujte důvody. I povinná zastávka může zůstat mimo plán, například kvůli nedostupné cestě nebo příliš krátkému dni. V takovém případě zvolte **Upravit plán**.
4. Zvolte **Trasa dne**. Číslo odkazuje na stejné místo v mapě i průvodci, pořadí návštěv určuje čas. Vraťte se přes **Můj itinerář** a vyberte **Průvodce PDF**. Pro tisk se použije výřez z doby výpočtu. Po úpravě výběru nebo opětovném otevření projektu sestavte itinerář znovu.

V části **Otevírací doba míst** zvolte památku a zadejte jeden interval v místním čase. Pro omezení na určité dny v týdnu nastavte první den výletu. Plán započítá čekání a hlídá, aby návštěva skončila nejpozději při zavření. Časy ověřte u provozovatele, mimořádné uzavírky a svátky se nenačítají.

Délka trasy zahrnuje i odhad přístupu k síti cest vzdušnou čarou. Čáry na mapě zobrazují pouze úseky po známých cestách. Výpočet pracuje vždy s jednou oblastí. Bez její pěší sítě lze odhadnout pořadí návštěv podle vzdušných vzdáleností, skutečný limit chůze nelze ověřit. Před odchodem si ověřte vstupy, přístupnost a otevírací dobu. [Výpočet itineráře](itineraries.md) · [Ukázka průvodce Římem](https://michaltichygoole-ui.github.io/terraguide/examples/v2/rome-guide.pdf)

## Kde najdu WC nebo lavičku?

1. Otevřete **Co je poblíž?** a zvolte výchozí bod. U itineráře nebo importované trasy GPX můžete hledat také **Podél trasy**.
2. U WC zkuste **Pouze bezplatné WC** a v **Filtry a dostupnost** zapněte **Jen výslovně veřejné**. Ve výchozím seznamu mohou být i WC s neznámou dostupností. U každého výsledku otevřete **Podrobnosti a zdroj**. Údaj o bezbariérovém WC nezaručuje průchodnost cesty. U vody ověřte aktuální značení na místě.
3. Volba **Vrstva v mapě** ukáže značky vybrané kategorie. **Připnout** zachová konkrétní službu i po vypnutí vrstvy. Teprve **Přidat zastávku** vloží očíslovaný bod mezi cíle výletu. Pokud je k dispozici **Pěší trasa GPX**, soubor obsahuje úsek po známých cestách.

[Počty služeb a filtry](services.md) · [Zdroje a rozsah pěších sítí](mobility.md)

## Pěšky kolem Karlštejna

1. Otevřete [Karlštejn](https://michaltichygoole-ui.github.io/terraguide/#karlstejn). Typ **Pěší turistika** zapne značené trasy a rozcestníky. Pokud chcete vidět i zastávky, zapněte zvlášť **Veřejná doprava**. Platnost dat PID najdete v pokročilém nastavení. Aktuální spoje ověřte na [webu PID](https://pid.cz/).
2. Mapu posouvejte tažením. Přiblížení upravíte tlačítky **+** a **−**, kolečkem nebo dvěma prsty. Pro přesnější výběr stiskněte **Vybrat oblast** a tažením vyznačte obdélník. Editor podle něj určí střed a poloměr. Tlačítkem se severkou se vrátíte k výchozímu výřezu destinace.
3. Máte-li vlastní trasu, před importem si rozpracovanou mapu uložte. Volba **GPX** otevře novou mapu kolem trasy. Soubor může mít až 5 MB a 50 000 bodů. Musí obsahovat alespoň jeden úsek trasy se dvěma body. Dlouhé trasy rozdělte na menší části. Nespojené úseky zůstanou oddělené.
4. Vyberte **Přidat bod**, klepněte na místo srazu a vyplňte název, poznámku a barvu. Pokud popisek překrývá cestu, otevřete detail bodu, zvolte **Přesunout popisek** a klepněte na nové místo. Souřadnice bodu zůstanou stejné.

Přepínač **Nastavení → Vrstvy mapy → Turistické trasy** ovládá průhlednou vrstvu Waymarked Trails. Na mobilu se zavřeným panelem stačí klepnout na ikonu trasy vpravo. Volba se uloží v prohlížeči. Pro tisk a offline použití jsou dostupné [místní trasy v 11 oblastech](data-coverage.md). V [Krkonoších](https://michaltichygoole-ui.github.io/terraguide/#krkonose) lze zapnout i **Vrstevnice**. Rozestup 50, 100 nebo 200 metrů se mění s přiblížením.

Seznam míst určuje pořadí návštěv. Skutečný průběh pěší cesty si před odchodem ověřte podle značení a aktuálních podmínek.

## Typ mapy, styl a jazyk

**Typ mapy** nastavuje výběr vrstev a ovlivňuje pořadí zajímavostí. Zvolte jej před ručními úpravami vrstev. Nabídka **Všechny styly** mění vzhled podkladu.

| Co potřebujete | Doporučený styl |
| --- | --- |
| Městské ulice a památky | **Klasický** nebo **Moderní** |
| Teplé odstíny papíru nad současnými daty | **Historický** |
| Pěšiny, parky a lesy | **Přírodní** nebo **Turistický** |
| Méně detailů v pozadí | **Jednoduchý** nebo **Dopravní** |
| Výraznější kresbu, tmavý podklad nebo úsporný tisk | **Kontrastní**, **Tmavý** nebo **Černobílý** |

V části **Pokročilé nastavení** upravíte název mapy, velikost popisků, barvu značek a poloměr od 100 m do 100 km. **Jazyk mapy** určuje také jazyk průvodce. Pro anglický výstup v českém editoru zvolte **English**. Jazyk samotného editoru přepnete u ikony zeměkoule.

## Export a tisk

V nabídce **Exportovat** nebo na telefonu **Export** zvolte formát souboru.

| Formát | Co získáte |
| --- | --- |
| PDF | Mapový list nebo vícestránkového průvodce |
| Vektorová mapa v PDF | Vektorový podklad, místní trasy, čísla míst, popisky v latince a rejstřík. Bez ilustrací, QR kódu a značek služeb |
| Vektorový atlas 2 × 2 v PDF | Přehled a čtyři stejně podrobné listy A1 až B2 s překryvem 10 %. Pro delší rejstřík přibudou další stránky |
| PNG, JPEG | Obrázek mapového listu včetně zvolených tiskových prvků |
| GeoJSON, GPX, KML | Vybrané body, importované úseky a vypočtené pěší cesty v souřadnicích WGS 84 |

Pro běžný tisk ponechte **A4 při 300 DPI**. Můžete zvolit A5 až A0 nebo vlastní délku stran od 148 do 1 200 mm, orientaci, okraje 4 až 25 mm, legendu a QR kód. Při překročení limitu 42 megapixelů snižte rozlišení. Pro A0 vyberte 150 DPI. Pokud se nevejde legenda, snižte počet míst nebo zvolte větší papír. Při dalším šíření zachovejte [údaje o zdrojích](../ATTRIBUTION.md).

## Uložení, práce bez připojení a sdílení

Tlačítko **Moje poloha** použije polohu zařízení až po vašem souhlasu. Mimo připravené oblasti může poskytovatel mapových podkladů OpenFreeMap podle požadovaných dlaždic rozpoznat, kterou oblast prohlížíte.

- **Moje mapy → Uložit aktuální mapu** uloží kopii projektu v daném prohlížeči. Pro zálohu nebo přenos do jiného zařízení použijte **Stáhnout JSON** a později **Otevřít JSON**. Soubor obsahuje i vaše poznámky, importované trasy a nastavení výletu včetně zadaného ubytování. Vypočtenou trasu si uložte samostatně do GPX nebo PDF.
- **Moje mapy → Oblasti pro použití offline** umožňuje samostatně stáhnout mapu včetně dostupných služeb a pěší sítě. U potřebné oblasti stiskněte **Stáhnout** a počkejte, až se objeví **Odebrat**. Před cestou vypněte připojení, otevřete uloženou mapu ve stejném prohlížeči a vyzkoušejte tiskový náhled. Pokud výřez přesahuje staženou oblast, zmenšete poloměr nebo posuňte střed.
- **Sdílet → Kopírovat odkaz** a QR kód přenášejí destinaci, souřadnice výřezu a nastavení vzhledu. Před sdílením zkontrolujte, zda střed mapy neprozrazuje soukromou polohu. Vlastní body, poznámky, trasu GPX a ruční pořadí míst odkaz vynechá. Přesnou podobu mapy včetně osobních úprav uchová PDF nebo obrázek.

[Ochrana soukromí](../PRIVACY.md) · [Licence dat](../DATA_LICENSES.md) · [Podrobnosti o režimu offline v angličtině](offline.md)
