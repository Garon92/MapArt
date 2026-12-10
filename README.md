# MapArt

Plánovač obrázků na mapy do Minecraftu. Vložíš obrázek a uvidíš přesně, jak bude vypadat na mapách. Doladíš výřez, barvy a nápisy a stáhneš soubor, ze kterého jdou mapy vyrobit bod po bodu. Běží celý v prohlížeči.

**Web:** https://garon92.github.io/MapArt/

## Co to umí

- **Obrázek:** vybereš ho, přetáhneš na stránku (i přímo z jiné stránky, když to ta stránka dovolí) nebo vložíš ze schránky, jde vložit i zkopírovaná adresa obrázku. Umí PNG, JPG, GIF, WebP i SVG (vektor zůstane ostrý i na víc mapách). Velké fotky se samy zmenší, i obří ze 100Mpx fotoaparátu (po krocích, které zvládne i iPhone), dlouhý pruh nebo panorama si přitom nechá dost bodů, aby se na mapách nerozmazal. Fotka z telefonu se otočí podle toho, jak byla vyfocená. Na celý průhledný obrázek a soubor, který prohlížeč neumí otevřít (třeba HEIC nebo TIFF), upozorní srozumitelnou hláškou. Na fotku HEIC z iPhonu nebo soubor, který není obrázek, upozorní srozumitelnou hláškou. Jde začít i bez obrázku, jen s pozadím a nápisem.
- **Ukázka:** kdo nemá obrázek po ruce, otevře z úvodní stránky ukázkovou krajinu na 2 × 2 mapách a vyzkouší si na ní úpravy. Krajinu nakreslí kód přímo v prohlížeči (nic se nestahuje) a do Rozdělaných se stejně jako šablona dostane až po první změně.
- **Šablony:** přání k narozeninám, vánoční přání, novoroční PF (vždy na příští rok), Valentýn, Velikonoce, Den matek, pozvánka na akci (kde a kdy), diplom, jmenovka, cedule k základně, cedule k obchodu, plakát „Hledá se“ (hláška po otevření rovnou nabídne postavičku hledaného hráče), výstraha „Pozor!“, rozcestník se šipkami, mapa jen s nápisem a Kreslení: prázdná bílá mapa, na které je hned připravená tužka s mřížkou 16 × 16 políček (jako textura v Minecraftu). Po výběru stačí přepsat jméno nebo zboží (tlačítkem Přepsat v náhledu), obrázek jde přidat i do šablony.
- **Rozdělané mapy:** každá mapa se průběžně ukládá v prohlížeči. Tlačítko Nový ji nesmaže, zůstane na úvodní stránce v seznamu s náhledem a jde kdykoli otevřít (nejvýš 40 posledních). Mapa ze šablony se do seznamu dostane až po první změně; nezměněná jde stejně jedním klepnutím otevřít znovu, takže by seznam jen zahlcovala. Když prohlížeč mapu uložit nedokáže (plné úložiště, anonymní okno), aplikace jednou upozorní a nabídne stažení souboru; o trvalé úložiště žádá potichu (ne ve Firefoxu, ten by se ptal). V Safari, které data stránek po týdnu bez návštěvy maže, je u rozdělaných map upozornění, ať si mapu stáhneš. Tlačítko Udělat kopii v části Stáhnout (nebo ikona kopie u rozdělané mapy) udělá kopii, třeba pro stejnou mapu s jiným jménem; původní zůstane, jak je. Vidět jsou dva řádky, zbytek ukáže tlačítko Zobrazit všechny.
- **Postavička hráče:** podle jména ve hře (Java i Bedrock) načte skin a udělá z něj hlavu nebo celou postavu bod po bodu, volitelně se jménem. V šabloně se postavička s nápisy srovná pod sebe, aby se nepřekrývaly: postavička přijde tam, kde byla mezi nápisy největší mezera (u Hledá se mezi nadpis a jméno, u diplomu pod nadpis), nápisy zůstanou v původním pořadí. Jméno se pošle jen službě, která skin hledá (playerdb.co a textures.minecraft.net, u Bedrocku GeyserMC).
- **Velikost:** 1 až 8 map na šířku i na výšku, tedy až 64 map a 1024 × 1024 bodů. Jedna mapa je 128 × 128 bodů a na zdi zabere jeden rámeček. Když obrázek tvarem nesedí, nástroj poradí počet map, se kterým se ořízne nejmíň. Upozorní i na malý obrázek, který by se na mapách rozmazal. Kolem obrázku jde přidat ohraničení v barvě mapy. Pozadí (tam, kde obrázek nic nemá) je průhledné, v jedné barvě, nebo v přechodu shora dolů přes celý obrázek se stejnými hotovými přechody jako u nápisů, třeba nebe nebo západ slunce za přáním.
- **Výřez:** vyplnit celé mapy, ukázat celý obrázek, nebo roztáhnout. Obrázek se v náhledu posouvá tažením a přibližuje Ctrl + kolečkem nebo sevřením prstů. Dá se otočit i zrcadlit. Ostré pixely jsou pro pixel art. Odstranit pozadí udělá jednobarevné pozadí kolem obrázku (třeba bílé u obrázku z internetu) průhledné: barvu vezme z okraje, uzavřená místa uvnitř nechá a citlivostí jde nastavit, jak podobné odstíny ještě zmizí. Pozadí je průhledné, nebo v barvě mapy.
- **Barvy:** jas, kontrast, sytost a ostrost (doostření zmenšené fotky, aby měla zpátky detaily). Tlačítko Automaticky je nastaví samo podle fotky (roztáhne tóny, mdlé fotce přidá sytost, zmenšené ostrost), Výchozí je vrátí na nulu. Dvojklik na posuvník vrátí výchozí hodnotu. Paleta umí všech 244 barev map, nebo jen odstíny, které jdou postavit z bloků, buď do schodů, nebo naplocho. Rozptyl barev: Floyd–Steinberg, Jarvis–Judice–Ninke, Stucki, Burkes, Sierra Lite, Atkinson, mřížka Bayer 2 × 2, 4 × 4 a 8 × 8, nebo žádný. Po otevření obrázku aplikace pozná kresbu, logo nebo nápis (pár čistých barev pokryje skoro celý obrázek) a rozptyl vypne, u fotky ho naopak zapne. Tlačítko Porovnat ukáže všechny druhy rozptylu vedle sebe na stejném kousku obrázku zvětšeném 2× (vybere ho tam, kde je nejvíc barev) a vybírá se klepnutím. Nejbližší barva se hledá v prostoru Oklab, takže odpovídá tomu, jak barvy vidí oko. Volba Bloky (pod paletou) omezí mapu na bloky, které jde v survivalu sehnat: Bez drahých bloků vynechá 7 barev, které jdou postavit jen z bloků z devíti drahých surovin (železo, surové železo, zlato, diamant, smaragd, lapis, redstone), Jen vlna a koberce nechá 16 barev vlny (bílá je pak v seznamu bloků bílá vlna). Platí pro celou mapu včetně pozadí, ohraničení, nápisů a ručních úprav, výběr barvy vynechané barvy nenabízí.
- **Nápisy:** vlastní pixelové písmo s českou diakritikou je ostré i v nejmenší velikosti. Dále jde použít tučné Figtree a patkové Fraunces. Nastavuje se barva písmen (nebo duha: každé písmeno jinou barvou, pořád dokola červená, oranžová, žlutá, zelená, modrá a fialová; nebo přechod shora dolů: Oheň, Zlato, Led, Moře, Tráva, Bonbon, Nebe a Západ, každý řádek nápisu má přechod přes výšku písmen; stupně přechodů jsou ručně vybrané barvy palety, takže vyjdou pěkné pásy bez šedi; nebo vlastní přechod: barva nahoře a dole podle sebe, mezi ně se doplní až tři barvy palety nejblíž cestě v OkLCh, s jasem jedním směrem, ať pásy neskáčou), zarovnání řádků (vlevo, na střed, vpravo) a obrys, stín nebo podklad (barevný obdélník pod nápisem, aby byl čitelný i přes fotku). Nápis se táhne v náhledu a u středu obrázku (u víc map i u středu každé mapy) se sám přichytí, purpurová čára ukáže, ke kterému středu; s Altem se nepřichytává. Šipkami se posune o jeden bod. Celý mimo mapu nejde odtáhnout, jeho střed na ní vždy zůstane. Když se nápis na mapu nevejde (třeba dlouhé jméno v šabloně), ukáže se pod textem upozornění, rámeček v náhledu zčervená a jde to opravit jedním klepnutím: Zmenšit, ať se vejde, Na dva řádky (jen když se tak vejde a nepřekryje jiný nápis), nebo Posunout na mapu. Když už nic z toho nejde, upozornění poradí nápis zkrátit nebo přidat mapu. Klepnutím ho vybereš a tlačítkem Přepsat pod ním (na počítači i dvojklikem nebo Enterem) rovnou otevřeš jeho text označený k přepsání, i na telefonu bez hledání dole v panelu. Tlačítko Kopie přidá další nápis se stejným vzhledem pod ten původní. Symboly ♥ ★ ☺ ♫ ✓ → jdou vložit tlačítky, pod tlačítkem ⋯ jsou další s náhledem v pixelovém písmu: kytka, slunce, dort, dárek, vločka, stromeček, vajíčko, zajíček, diamant, meč, krumpáč, domek, dopis, výstraha, křížek a šipky. Pixelové písmo kreslí i emoji z mobilu (❤️ jako ♥, 💎 jako diamant, 🏠 jako domek) a upozorní na znaky, které nemá. Rozptyl barev se ho nikdy netýká. V nabídce barev ukáže náhled barvu už při najetí myší nebo šipkami, změní se až kliknutím.
- **Kreslení po bodech:** tužka, guma, výplň souvislé plochy, kapátko a tvary: čára, obdélník a kruh (táhne se od rohu k rohu, během tažení je tvar vidět i s rozměry pod náhledem, se Shiftem rovná čára, čtverec nebo přesný kruh, Esc nebo druhý prst ho zruší; v mřížce se tvary počítají po políčkách, takže jsou čisté jako pixel art; druhé klepnutí na Obdélník nebo Kruh, případně druhý stisk O nebo K, přepne na plné tvary, ikona se vybarví a volba se pamatuje). Štětec má 1 až 16 bodů a jde kreslit i průhlednou barvou. S Mřížkou (klávesa M) kreslí velké body přesně vedle sebe jako pixel art: štětec 8 dá 16 × 16 políček na mapu, mřížka je při kreslení vidět a rámeček pod myší ukáže políčko, které se vybarví. Velikost štětce a mřížka se pamatují. Vedle tlačítka Barva je řada rychlých barev: naposledy použité a k nim základní (bílá, červená, žlutá, zelená, modrá, hnědá), přepínají se jedním klepnutím bez otevírání palety. Předchozí barva je vždy první, takže se mezi obrysem a výplní přepíná pořád na stejném místě. Zrcadlo (klávesa Z) kreslí souměrně podle středu obrázku: zleva doprava, shora dolů, nebo do všech čtyř čtvrtin. Další klepnutí přepne na další druh, osa je přes náhled vidět a čárkované rámečky ukážou, kam dopadnou kopie štětce. Zrcadlí se tužka, guma, výplň, tvary i nálepky. Klik se Shiftem natáhne rovnou čáru od posledního bodu, při držení Shiftu je vidět, kudy povede. Úpravy leží ve vrstvě nad obrázkem, guma vrací body z obrázku. Od zvětšení 6× se ukáže mřížka bodů. Při kreslení Ctrl + kolečko přibližuje pohled a mezerník s tažením ho posouvá.
- **Nálepky** (klávesa N): 28 vlastních pixelových obrázků 16 × 16 bodů, nakreslených jen z barev map: srdce, hvězda, smajlík, dort, dárek, balónky, koruna, pohár, slunce, duha, mráček, tulipán, jablko, stromeček, sněhulák, kraslice, dýně, duch, kočka, pejsek, zajíček, motýl, zmrzlina, raketa, domeček, drahokam, meč a krumpáč. Poprvé se nabídka otevře sama, potom tlačítkem Nálepka (nebo dalším klepnutím na nástroj). Velikost 1× až 16× (2× = 32 × 32 bodů) mění tlačítka − a + nebo klávesy [ a ]. Nálepka je pod myší vidět předem a kliknutím se otiskne; prstem se dá před puštěním posunout, puštěná mimo obrázek, druhým prstem nebo Esc se nedá. Na místě rychlých barev jsou rychlé nálepky (naposledy použité a další). Se zrcadlem se otiskne i převrácená kopie. V jiné paletě se barvy nálepky převedou na nejbližší povolené jako u tužky. Nálepka leží ve vrstvě úprav, takže ji guma vrátí na obrázek a Zpět ji vrátí celou.
- **Náhled:** ukazuje přesně body map, takže co je v náhledu, to je v souboru. Přepíná se na pohled na zeď z rámečků, na předlohu a na porovnání, kde je vlevo předloha a vpravo mapa a dělicí čára se posouvá tažením nebo šipkami. Na zdi je jedna kostka přesně jedna mapa a průhlednými body prosvitne rámeček (březový okraj a hnědé pozadí) jako ve hře, nebo zeď, když se zapnou neviditelné rámečky. Zeď jde vybrat, ať je vidět, jak mapy sednou na tu svoji: šedá, kamenné cihly, cihly, dubová a smrková prkna nebo křemen. Při najetí myší ukáže barvu bodu a blok, ze kterého se dá postavit. Na telefonu se při ladění dole v panelu ukáže malý náhled v rohu, klepnutím vrátí nahoru a jde přetáhnout do jiného rohu. Když by po zastavení stránky zakrýval tlačítko, pole nebo jezdec posuvníku, uhne do volného rohu a pak se vrátí. Při psaní se drží nad klávesnicí a pole, do kterého se píše, nikdy nezakryje.
- **Předmět ve hře:** název mapy, jeho barva a popisek pod názvem. Náhled ukazuje, jak bude vypadat ve hře.
- **Stažení:** soubor `.mapart.json`, popsaný níže (jmenuje se podle mapy: podle názvu předmětu, obrázku nebo nápisů, třeba `vsechno-nejlepsi-kuba.mapart.json`, ať správce soubory od dětí rozliší), a obrázek PNG, buď jen mapy, nebo mapy pověšené na zdi vybrané v pohledu Na zdi (třeba pro poslání rodině) (na počítači jde i zkopírovat do schránky a vložit rovnou do zprávy, na telefonu a tabletu poslat přes sdílení, třeba do fotek). Soubor jde zase otevřít a pokračovat v úpravách. Kde to prohlížeč umí (iPad, iPhone, Safari), jde soubor tlačítkem Poslat rovnou sdílet do Discordu nebo zpráv.
- **Do vlastního světa v Javě** (hra jednoho hráče, Minecraft Java 26.1 a novější): v části Stáhnout tlačítko Soubory map… stáhne ZIP se soubory map `data/minecraft/maps/<číslo>.dat` a návodem a ukáže příkaz `/give` pro každou mapu (s názvem, popiskem a dílem, zkrácený tak, aby se vešel do chatu, tj. 256 znaků) s tlačítkem Kopírovat. Mapy jsou zamčené a mají čísla od 100 000 výš (začátek náhodně po tisících), takže nepřepíšou mapy ve světě. Každá mapa si svá čísla pamatuje: znovu stažená přepíše své staré soubory a mapy ve světě se změní, jiná mapa nebo kopie dostane nová čísla. Soubor je stejný, jaký zapisuje nástroj správce, a byl vyzkoušený na testovacím serveru 26.3.
- **Stavba z bloků:** tlačítko Soubor stavby… (v části Stáhnout a u seznamu bloků) stáhne soubor stavby `.nbt` pro mod Litematica nebo pro příkaz `/place template` ve hře jednoho hráče (Minecraft Java 1.21 a novější). Výšky schodů spočítá tak, aby hra na mapě nakreslila přesně odstíny z náhledu: přidá řadu bloků nad horním okrajem, podpěry pod písek a lišejník, vodě dá hloubku 1, 5 nebo 10 bloků podle odstínu a hráz ze skla (sklo mapa nevidí); lišejník a pavučinu vedle vody vymění za pevný blok se stejnou barvou. Koberce dostanou podpěru a u vody se vymění za vlnu, štěrk a červený písek dostanou podpěru. Mapu s nejtmavším odstínem (ten z bloků postavit nejde) nabídne přepnout na tři odstíny nebo jeden. Podle zadaných souřadnic ukáže čtverce map a příkaz `/place` s rohem stavby. Vyzkoušené na testovacím serveru 26.3: postavené stavby (schody, naplocho, hodně vody) hra nakreslila na mapy bod po bodu stejně jako náhled.
- **Použité barvy:** seznam ukáže, kolik bodů má která barva. Najetím se barva v náhledu zvýrazní, tlačítko Najít v obrázku ji najde kliknutím do náhledu. Po kliknutí na ni jde barvu vyřadit (nahradí ji nejbližší jiná), nebo nahradit barvou, kterou vybereš; pozadí, ohraničení, nápisy a ruční úpravy zůstanou, jak jsou. Přepínač Bloky na stavbu spočítá bloky ve stacích a shulkerech pro stavbu v survivalu (s českými názvy z Minecraftu; u 38 barev jde blok vyměnit za jiný se stejnou barvou na mapě, třeba březová prkna místo písku, koberce místo vlny nebo štěrk místo kamene, každá z 107 možností vyzkoušená na mapě ve hře 26.3; volba platí pro všechny mapy v prohlížeči a projeví se i v kopírovaném seznamu a v souboru stavby), u víc map za všechny dohromady nebo jen pro vybranou mapu (ta se v náhledu orámuje), a tlačítko Kopírovat seznam je dá jako text do schránky, třeba do zprávy kamarádovi, který pomáhá stavět (když schránka nejde, stáhne se textový soubor).
- **Pohodlí:** zpět a znovu (Ctrl+Z, Ctrl+Shift+Z nebo Ctrl+Y), Ctrl+S stáhne soubor, klávesy 1 až 4 přepínají náhled a +, − a 0 přiblížení. Nástroje mají klávesy V, B, E, G, I, L, O, K a N, štětec a nálepka [ a ], F najde barvu kliknutím do obrázku. Vybraný nápis smaže Delete (hláška ho umí vrátit), Esc zruší výběr nápisu nebo hledání barvy. Otevření jiného souboru jde vrátit. Tmavý režim. Panel jde ovládat klávesnicí a ovládací prvky mají popisky pro čtečky obrazovky (upozornění, že se nápis nevejde, čtečka přečte sama). Ve vysokém kontrastu Windows zůstanou vidět barvy vzorků, palety i náhledu a vybraný nástroj nebo pohled je zvýrazněný. Kdo má v systému omezené animace, tomu nic nevyjíždí. Celá aplikace se vejde i na nejužší telefon (320 bodů) a kontrast textu splňuje WCAG AA ve světlém i tmavém vzhledu. Jméno hráče, které ve hře být nemůže (háčky, mezery, délka), aplikace hned označí. Rozdělaná práce se drží v prohlížeči, stejně jako sbalené části panelu. Nápověda s postupem, zkratkami a tipy je pod otazníkem v záhlaví (nebo klávesa ?). Jednou otevřená aplikace funguje i bez internetu (`sw.js`): s internetem jde všechno ze sítě jako dřív, uložená kopie souborů se použije, jen když síť selže, takže se nesmíchá stará a nová verze.

## Soubor .mapart.json

Stažený soubor je obyčejný JSON. Hlavní je pole `maps` s přesnými barvami každé mapy bod po bodu, tak jak je hra ukládá. Kdo spravuje server, z něj mapy vyrobí bez dohadování. Kdyby se soubor cestou poškodil, prozradí to kontrolní součet.

| Pole | Co v něm je |
| --- | --- |
| `format`, `version` | vždy `"mapart"` a `1` |
| `title` | název projektu |
| `item.name` | název mapy ve hře, prázdný znamená bez vlastního názvu |
| `item.nameColor` | barva názvu, jedna ze 16 barev textu v Minecraftu (`gold`, `aqua`, `white`…) |
| `item.lore` | řádky popisku pod názvem |
| `player` | komu mapy patří (nepovinné) |
| `columns`, `rows` | kolik map je na šířku a na výšku, 1 až 8 |
| `mapSize` | vždy `128` |
| `maps[]` | jedna položka na mapu, po řádcích: `col`, `row`, `colors`, `crc32` |
| `maps[].col`, `maps[].row` | pozice mapy od nuly, `0, 0` je vlevo nahoře, když se na zeď díváš |
| `maps[].colors` | 16 384 bajtů v base64: 128 řádků po 128 bodech, shora dolů a každý zleva doprava |
| `maps[].crc32` | CRC-32 těch 16 384 bajtů, šestnáctkově |
| `encoding` | stručný popis kódování barev přímo v souboru |
| `project` | nastavení a předloha, aby šel soubor znovu otevřít. K výrobě map není potřeba. |

Bajt barvy je `id × 4 + odstín`, přesně jako pole `colors` v souboru mapy `data/minecraft/maps/<číslo>.dat`. Hodnota `id` je barva mapy od 1 do 61 (tabulka je v `js/palette.js`). Odstín násobí její RGB: 0 = ×180/255, 1 = ×220/255, 2 = ×255/255, 3 = ×135/255. Bajty 0 až 3 jsou průhledné.

### Jak se z toho stanou mapy ve hře

1. Každá položka `maps[]` se zapíše jako soubor mapy. Do `colors` jdou dekódované bajty, `locked` je 1, aby hra do mapy nic nedokreslila, `trackingPosition` je 0 a střed je daleko od míst, kde se hraje.
2. Mapa dostane volné číslo, které nepoužívá žádná mapa hráčů.
3. Hráč dostane předmět `filled_map` s tím číslem (`minecraft:map_id`), s názvem z `item.name` a popiskem z `item.lore`. U víc map se přidá řádek „Díl N/M · řádek R, sloupec S“, ať je jasné, kam která patří.

Do zamčené mapy hra nic nedokreslí. Popisek pod názvem v survivalu nikdo nezmění ani nepřidá. Název jde přejmenovat na kovadlině jako u každého předmětu a kopírovat ji jde na kartografickém stole jako každou zamčenou mapu.

## Kód

| Soubor | Co dělá |
| --- | --- |
| `js/palette.js` | 61 barev map a jejich 4 odstíny, bloky na výběr pro každou barvu s českými názvy z Minecraftu |
| `js/convert.js` | úpravy obrázku, odstranění pozadí, převod na barvy map, rozptyl, nápisy a dělení na mapy |
| `js/projects.js` | seznam rozdělaných map v prohlížeči (IndexedDB) |
| `js/skin.js` | postavička ze skinu: přední pohled na hlavu nebo postavu, hledání skinu podle jména |
| `js/worker.js` | doostření, úpravy barev a převod barev ve vlastním vlákně (od 2 map), ať se stránka ani na pomalém telefonu nesekne |
| `js/paint.js` | vrstva ručních úprav: uložení do běhů, čára a souvislá plocha |
| `js/format.js` | soubor `.mapart.json`: zápis, kontrola a CRC-32 |
| `js/mapdat.js` | mapy do vlastního světa: soubor mapy `.dat` (gzip NBT), ZIP a příkaz `/give` do chatu |
| `js/structure.js` | soubor stavby `.nbt` (Litematica, `/place`): výšky schodů podle odstínů, voda, podpěry a pravidla, podle kterých hra kreslí mapu |
| `js/pixelfont.js` | pixelové písmo 5 × 7 s českou diakritikou |
| `js/sample.js` | ukázková krajina pro první vyzkoušení, kreslí ji kód |
| `js/stickers.js` | nálepky: vlastní pixelové obrázky 16 × 16 bodů z barev map |
| `js/app.js` | ovládání stránky |
| `js/store.js` | rozdělaná práce v IndexedDB |
| `sw.js` | služba na pozadí: soubory aplikace pro chvíle bez internetu (nejdřív vždy síť) |

## Vývoj

Bez sestavování, stačí statický server:

```bash
npm start
```

Testy logiky:

```bash
npm test
```

## Nové verze

GitHub Pages nechává prohlížeč držet každý soubor deset minut, takže hned po nasazení by mohl běžet starý kód, nebo směs, která se ani nespustí. Soubory jedné verze mají skoro stejné datum v hlavičce `Last-Modified` (nahrávají se pár sekund, takže se může lišit o sekundu). Krátký skript v `index.html` podle něj pozná zastaralé soubory (o víc než půl minuty starší než stránka), stáhne je znovu a stránku jednou obnoví. Rozdělaná práce se při tom neztratí.

## Zdroje a licence

- Barvy map odpovídají tabulce `MapColor` v Javě 1.17 až 26.x a tomu, jak je hra ztmavuje.
- Písma Figtree a Fraunces, SIL Open Font License. Pixelové písmo je vlastní.
- Minecraft je značka Mojang Studios a Microsoftu, projekt s nimi nijak nesouvisí.
