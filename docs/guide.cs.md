# Jak si v TerraGuide připravit mapu na cestu

[Otevřít editor](https://michaltichygoole-ui.github.io/terraguide/) · [Ukázkové mapy a pokrytí](../README.cs.md#ukázkové-mapy-a-pokrytí)

Na počítači najdete **Nastavení** a **Místa** v levém panelu. Na telefonu jsou obě volby dole pod mapou. **Průvodce** a **Moje mapy** na telefonu otevřete z nabídky **Menu** vpravo nahoře.

## Praha na jednu stránku

1. Otevřete [Prahu](https://michaltichygoole-ui.github.io/terraguide/#prague). V poli **Destinace** můžete také zadat název památky, třeba `Karlův most`, nebo zeměpisnou šířku a délku ve tvaru `50.0873, 14.414`. Vyberte výsledek nebo potvrďte zvýrazněnou položku klávesou Enter.
2. Zvolte **Městská mapa**, poloměr **1,5 km** a styl **Klasický**. Nechte zapnuté **Památky a zajímavosti** a **Veřejná doprava**. Městská mapa Prahy zvýrazňuje metro. Pro další dostupné linky přepněte typ mapy na **Veřejná doprava**.
3. Na kartě **Místa** nastavte horní hranici na 10 míst. Kliknutím na číslo v mapě nebo název v seznamu otevřete podrobnosti. U vybraných památek najdete popis a odkaz na zdroj. Vzdálenost k nejbližší dostupné zastávce se měří vzdušnou čarou.
4. Šipkami změňte pořadí míst. Čísla se upraví také v legendě a průvodci. Křížkem místo odeberete a do výběru se může doplnit další. **Obnovit výběr** vrátí automatické řazení a znovu zahrne skryté památky.
5. Otevřete **Náhled**, zkontrolujte čitelnost a zvolte **Stáhnout PDF**. Pro vícestránkovou verzi s detailem mapy a popisy míst otevřete **Průvodce**. Náhled průvodce ukazuje první stránku.

[Mapa Prahy v PDF](../public/examples/prague.pdf) · [Průvodce Prahou v PDF](../public/examples/prague-guide.pdf)

## Pěšky kolem Karlštejna

1. Otevřete [Karlštejn](https://michaltichygoole-ui.github.io/terraguide/#karlstejn). Typ **Pěší turistika** zapne značené trasy a rozcestníky. Pokud chcete vidět i zastávky, zapněte zvlášť **Veřejná doprava**. Platnost dat PID najdete v pokročilém nastavení. Aktuální spoje ověřte na [webu PID](https://pid.cz/).
2. Mapu posouvejte tažením. Přiblížení upravíte tlačítky **+** a **−**, kolečkem nebo dvěma prsty. Pro přesnější výběr stiskněte **Vybrat oblast** a tažením vyznačte obdélník. Editor podle něj určí střed a poloměr. Tlačítkem se severkou se vrátíte k výchozímu výřezu destinace.
3. Máte-li vlastní trasu, před importem si rozpracovanou mapu uložte. Volba **GPX** otevře novou mapu kolem trasy. Soubor může mít až 5 MB a 50 000 bodů. Musí obsahovat alespoň jeden úsek trasy se dvěma body. Dlouhé trasy rozdělte na menší části. Nespojené úseky zůstanou oddělené.
4. Vyberte **Přidat bod**, klepněte na místo srazu a vyplňte název, poznámku a barvu. Pokud popisek překrývá cestu, otevřete detail bodu, zvolte **Přesunout popisek** a klepněte na nové místo. Souřadnice bodu zůstanou stejné.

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
| PNG, JPEG | Obrázek mapového listu včetně zvolených tiskových prvků |
| GeoJSON, GPX, KML | Vybrané body a případné importované úseky trasy v souřadnicích WGS 84 |

Pro běžný tisk ponechte **A4 při 300 DPI**. Můžete zvolit A5 až A0 nebo vlastní délku stran od 148 do 1 200 mm, orientaci, okraje 4 až 25 mm, legendu a QR kód. Při překročení limitu 42 megapixelů snižte rozlišení. Pro A0 vyberte 150 DPI. Pokud se nevejde legenda, snižte počet míst nebo zvolte větší papír. Při dalším šíření zachovejte [údaje o zdrojích](../ATTRIBUTION.md).

## Uložení, práce bez připojení a sdílení

Tlačítko **Moje poloha** použije polohu zařízení až po vašem souhlasu. Mimo připravené oblasti může poskytovatel mapových podkladů OpenFreeMap podle požadovaných dlaždic rozpoznat, kterou oblast prohlížíte.

- **Moje mapy → Uložit aktuální mapu** uloží kopii projektu v daném prohlížeči. Pro zálohu nebo přenos do jiného zařízení použijte **Stáhnout JSON** a později **Otevřít JSON**. Soubor obsahuje i vaše poznámky a trasy.
- **Moje mapy → Oblasti pro použití offline** umožňuje stáhnout podklady samostatně. U potřebné oblasti stiskněte **Stáhnout** a počkejte, až se objeví **Odebrat**. Před cestou vypněte připojení, otevřete uloženou mapu ve stejném prohlížeči a vyzkoušejte tiskový náhled. Pokud výřez přesahuje staženou oblast, zmenšete poloměr nebo posuňte střed.
- **Sdílet → Kopírovat odkaz** a QR kód přenášejí destinaci, souřadnice výřezu a nastavení vzhledu. Před sdílením zkontrolujte, zda střed mapy neprozrazuje soukromou polohu. Vlastní body, poznámky, trasu GPX a ruční pořadí míst odkaz vynechá. Přesnou podobu mapy včetně osobních úprav uchová PDF nebo obrázek.

[Ochrana soukromí](../PRIVACY.md) · [Licence dat](../DATA_LICENSES.md) · [Podrobnosti o režimu offline v angličtině](offline.md)
