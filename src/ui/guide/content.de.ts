import type { Technique } from "../../engine/difficulty";
import type { TechniqueText } from "./content";

/** The German words for `TECHNIQUE_TEXTS`. */
export const GERMAN_TEXTS: Record<Technique, TechniqueText> = {
  "full-house": {
    summary: "Ein leeres Feld in einer Zeile, einer Spalte oder einem Block",
    idea: "Jede Zeile, jede Spalte und jeder Block enthält die Ziffern 1 bis 9 je einmal. Stehen acht der neun schon da, passt ins letzte Feld nur noch die Ziffer, die fehlt.",
    spot: "Achte auf Zeilen, Spalten und Blöcke, die fast voll sind, und zähle von 1 bis 9, bis dir eine Ziffer fehlt. Jede Ziffer, die du einträgst, kann woanders eine einzelne Lücke hinterlassen, also schau gleich noch einmal.",
  },
  "hidden-single": {
    summary: "Eine Ziffer, für die nur noch ein Platz bleibt",
    idea: "Jede Zeile, jede Spalte und jeder Block braucht jede Ziffer irgendwo. Wenn eine Ziffer durch ihre anderen Vorkommen in allen leeren Feldern bis auf eines ausgeschlossen ist, gehört sie in dieses eine. Versteckt heißt sie, weil das Feld noch für andere Ziffern offen aussehen kann.",
    spot: "Nimm eine Ziffer und einen Block, in dem sie noch fehlt. Jedes andere Vorkommen dieser Ziffer sperrt seine ganze Zeile und Spalte, also zieh diese Linien in Gedanken durch den Block. Bleibt ein leeres Feld übrig, hast du es gefunden. Mit Zeilen und Spalten geht das genauso.",
  },
  "naked-single": {
    summary: "Ein Feld, in das nur eine Ziffer passt",
    idea: "Ein Feld kann keine Ziffer aus seiner Zeile, seiner Spalte oder seinem Block wiederholen. Wenn dort zusammen schon acht verschiedene Ziffern stehen, passt nur noch die neunte. Hier fragst du, was in ein Feld passt, statt wo eine Ziffer hinpasst.",
    spot: "Schau dorthin, wo sich eine volle Zeile, eine volle Spalte und ein voller Block treffen. Geh 1 bis 9 durch und streiche jede Ziffer, die dort schon steht. Mit vollständigen Notizen ist es einfach ein Feld mit einer Notiz.",
  },
  pointing: {
    summary: "Eine Ziffer liegt im Block auf einer Linie und räumt deren Rest",
    idea: "Ein Block braucht jede Ziffer irgendwo. Wenn alle Plätze, die einer Ziffer im Block bleiben, in derselben Zeile oder Spalte liegen, landet sie auf jeden Fall auf dieser Linie. Also kann sie sonst nirgends auf der Linie stehen.",
    spot: "Suche eine Ziffer, für die in einem Block nur zwei oder drei Plätze bleiben, und schau, ob sie auf einer Linie liegen. Folge der Linie dann aus dem Block hinaus: Dort fällt die Ziffer aus den Notizen aller anderen Felder weg.",
  },
  claiming: {
    summary: "Eine Linie hält eine Ziffer in einem Block und räumt dessen Rest",
    idea: "Das sind die Zeigenden Ziffern andersherum. Wenn alle Plätze, die einer Ziffer in einer Zeile oder Spalte bleiben, in einem Block liegen, beansprucht die Linie die Ziffer für diese Felder. Also kann sie sonst nirgends im Block stehen.",
    spot: "Suche eine Ziffer, für die in einer Zeile oder Spalte nur zwei oder drei Plätze bleiben, und schau, ob sie im selben Block liegen. Wenn ja, fällt die Ziffer aus den Notizen der anderen Felder dieses Blocks weg.",
  },
  "shared-view": {
    summary: "Ein Feld, das jeden verbliebenen Platz einer Ziffer sieht",
    idea: "In einer Zeile, einer Spalte oder einem Block bleiben einer Ziffer nur wenige Plätze, und einer davon muss stimmen. Ein Feld, das alle diese Plätze sieht, kann die Ziffer nicht haben, egal welcher es wird. Im klassischen Sudoku machen das die Zeigenden und die Beanspruchten Ziffern. In einem Spielmodus können sich Felder auf mehr Arten sehen, und dann klappt es an mehr Stellen.",
    spot: "Finde eine Ziffer, für die in einer Zeile, einer Spalte oder einem Block nur zwei oder drei Plätze bleiben. Suche dann ein Feld, das alle sieht, vielleicht einen entlang der Zeile und den anderen über einen Springerzug, eine Diagonale, ein Fenster oder einen Käfig. Aus den Notizen dieses Felds fällt die Ziffer weg.",
  },
  thermometer: {
    summary: "Ziffern, die dem Rest eines Thermometers keinen Platz lassen",
    idea: "Die Ziffern steigen von der Kugel bis zum anderen Ende. Ein Feld muss also größer sein als die kleinste Ziffer, die davor passt, und kleiner als die größte, die danach passt. Jede andere Notiz darin fällt weg.",
    spot: "Beginne mit den langen: Bei einem Thermometer mit sechs Feldern ist die Kugel höchstens 4 und das andere Ende mindestens 6. Jede Ziffer, die du einträgst, und jede Notiz, die du streichst, kann die Grenzen im ganzen Thermometer verschieben. Geh es danach also wieder in beide Richtungen durch.",
  },
  dot: {
    summary: "Eine Ziffer ohne Partner auf der anderen Seite eines Punkts",
    idea: "Die Ziffern an einem Punkt unterscheiden sich um eins. Eine Ziffer passt also nur, wenn das Feld auf der anderen Seite um eins größer oder kleiner sein kann. Geht beides nicht, fällt die Ziffer aus den Notizen weg.",
    spot: "Suche einen Punkt mit wenigen Notizen auf einer Seite und geh dann die Notizen auf der anderen einzeln durch. Zwei Nachbarn ohne Punkt sagen dir nichts: Nicht jedes Paar, das sich um eins unterscheidet, bekommt einen Punkt.",
  },
  cage: {
    summary: "Ziffern, die nicht zur Summe eines Käfigs passen",
    idea: "Die Ziffern in einem Käfig ergeben zusammen seine Zahl, und keine wiederholt sich. Geh durch, wie sich diese Zahl mit den übrigen Notizen erreichen lässt. Eine Ziffer, die dabei nie vorkommt, fällt weg.",
    spot: "Beginne mit kleinen Käfigen und mit sehr kleinen oder sehr großen Zahlen, denn dort passen nur wenige Ziffern. Zwei Felder mit der Summe 3 sind 1 und 2, zwei mit der Summe 17 sind 8 und 9, und drei mit der Summe 6 sind 1, 2 und 3.",
  },
  "naked-pair": {
    summary: "Zwei Felder mit denselben zwei Notizen",
    idea: "Zwei Felder in derselben Zeile, derselben Spalte oder demselben Block haben dieselben zwei Notizen und sonst nichts, zum Beispiel 2 und 7. Eines davon ist die 2, das andere die 7. Du weißt noch nicht, welches welches ist, aber beide Ziffern sind vergeben, also kann kein anderes Feld dort sie haben.",
    spot: "Suche Felder mit genau zwei Notizen und dann einen Zwilling in derselben Zeile, derselben Spalte oder demselben Block. Streiche beide Ziffern aus den anderen Feldern dort.",
  },
  "hidden-pair": {
    summary: "Zwei Ziffern, die nur in dieselben zwei Felder passen",
    idea: "In einer Zeile, einer Spalte oder einem Block passen zwei Ziffern nur in dieselben zwei Felder. Sie brauchen beide Felder, also ist dort für nichts anderes Platz. Jede andere Notiz in den zwei Feldern fällt weg.",
    spot: "Verfolge Ziffern, nicht Felder. Finde in einer Zeile, einer Spalte oder einem Block eine Ziffer, für die nur zwei Plätze bleiben, und prüfe, ob eine andere Ziffer dieselben zwei Plätze hat. Versteckt heißt das Paar, weil die übrigen Notizen in den zwei Feldern es verdecken.",
  },
  "naked-triple": {
    summary: "Drei Felder, die zusammen nur drei Ziffern haben",
    idea: "Drei Felder in derselben Zeile, derselben Spalte oder demselben Block haben zusammen nur drei verschiedene Ziffern. Jedes Feld muss eine davon nehmen, also verbrauchen sie zusammen alle drei. Kein anderes Feld dort kann sie haben.",
    spot: "Suche Felder mit zwei oder drei Notizen aus denselben drei Ziffern. Ein Feld braucht nicht alle drei: Auch 1 2, 2 3 und 1 3 bilden einen Dreier.",
  },
  "hidden-triple": {
    summary: "Drei Ziffern, die nur in dieselben drei Felder passen",
    idea: "In einer Zeile, einer Spalte oder einem Block passen drei Ziffern nur in dieselben drei Felder. Sie werden alle drei füllen, also fällt jede andere Notiz in den drei Feldern weg.",
    spot: "Finde in einer Zeile, einer Spalte oder einem Block mit vielen leeren Feldern die Ziffern, für die zwei oder drei Plätze bleiben. Wenn drei dieser Ziffern in denselben drei Feldern bleiben, hast du es. Eine Ziffer muss nicht in alle drei passen.",
  },
  "naked-quad": {
    summary: "Vier Felder, die zusammen nur vier Ziffern haben",
    idea: "Ein Nackter Dreier, eine Nummer größer. Vier Felder in derselben Zeile, derselben Spalte oder demselben Block haben zusammen nur vier verschiedene Ziffern, also verbrauchen sie alle vier. Kein anderes Feld dort kann sie haben.",
    spot: "Such in Zeilen, Spalten und Blöcken mit vielen leeren Feldern. Beginne bei den Feldern mit den wenigsten Notizen und schau, ob vier davon mit vier Ziffern auskommen. Ein Feld mit nur zwei oder drei dieser Ziffern zählt auch.",
  },
  "hidden-quad": {
    summary: "Vier Ziffern, die nur in dieselben vier Felder passen",
    idea: "Ein Versteckter Dreier, eine Nummer größer. In einer Zeile, einer Spalte oder einem Block passen vier Ziffern nur in dieselben vier Felder. Sie brauchen alle vier, also fällt jede andere Notiz in den vier Feldern weg.",
    spot: "Dieser hier ist selten und gut verdeckt, also heb ihn dir auf, bis sonst kaum etwas hilft. Finde in einer fast leeren Zeile, einer Spalte oder einem Block die Ziffern mit höchstens vier Plätzen und prüfe, ob vier davon in denselben vier Feldern bleiben.",
  },
  "x-wing": {
    summary: "Eine Ziffer in den Ecken eines Rechtecks",
    idea: "Verfolge eine Ziffer. In zwei Zeilen bleiben ihr nur zwei Plätze, und die liegen in denselben zwei Spalten, also bilden die vier Plätze ein Rechteck. Die Ziffer muss zwei gegenüberliegende Ecken nehmen, und die Linien dazwischen ergeben das X. So oder so bekommen beide Spalten die Ziffer aus diesen Zeilen, also kann sie sonst nirgends in den zwei Spalten stehen.",
    spot: "Nimm eine Ziffer nach der anderen und finde die Zeilen, in denen sie genau zwei Plätze hat. Liegen zwei dieser Zeilen auf gleicher Höhe der Spalten, such in den zwei Spalten nach Notizen, die du streichen kannst. Es geht genauso, wenn du Zeilen und Spalten vertauschst.",
  },
  skyscraper: {
    summary: "Zwei Türme auf einem Sockel, und eine Spitze muss stimmen",
    idea: "Verfolge eine Ziffer, für die in zwei Spalten nur je zwei Plätze bleiben. Je ein Platz der beiden Spalten liegt in derselben Zeile: der Sockel. Die Ziffer passt nur einmal in diese Zeile, also muss sie in mindestens einer Spalte am anderen Ende stehen: am Dach. Ein Feld, das beide Dachfelder sieht (also mit jedem eine Zeile, eine Spalte oder einen Block teilt), kann sie nicht haben.",
    spot: "Nimm eine Ziffer und finde zwei Spalten, in denen sie genau zwei Plätze hat. Zwei der Enden liegen in einer Zeile und die anderen beiden nicht, wie bei Türmen verschiedener Höhe. Versuch es auch mit vertauschten Zeilen und Spalten.",
    yellow: "Der Sockel",
    green: "Das Dach",
  },
  "two-string-kite": {
    summary: "Eine Zeile und eine Spalte, in einem Block verknotet",
    idea: "Verfolge eine Ziffer, für die in einer Zeile nur zwei Plätze bleiben und in einer Spalte auch. Das sind die zwei Schnüre des Drachens, und sie sind verknotet: Je ein Ende liegt im selben Block. Die Ziffer passt nur einmal in diesen Block, also muss sie an mindestens einem der losen Enden stehen. Das Feld, das beide losen Enden sieht (also mit jedem eine Linie teilt), kann die Ziffer nicht haben.",
    spot: "Nimm eine Ziffer und finde eine Zeile und eine Spalte mit genau zwei Plätzen. Je ein Ende sollte im selben Block liegen, aber in verschiedenen Feldern. Prüfe dann das Feld, in dem sich die Linien von den losen Enden kreuzen. In manchen Spielmodi können mehr Felder beide sehen.",
    yellow: "Die verknoteten Enden",
    green: "Die losen Enden",
  },
  "xy-wing": {
    summary: "Drei Felder mit je zwei Notizen, die eine Ziffer erzwingen",
    idea: "Das mittlere Feld, der Drehpunkt, hat zwei Notizen, zum Beispiel 1 und 2. Es teilt eine Zeile, eine Spalte oder einen Block mit zwei anderen Feldern, den Flügeln: Einer hat 1 und 3, der andere 2 und 3. Ist der Drehpunkt 1, ist der erste Flügel 3, und ist er 2, ist der zweite 3. So oder so kann ein Feld, das beide Flügel sieht (also mit jedem eine Zeile, eine Spalte oder einen Block teilt), nicht 3 sein.",
    spot: "Achte auf Felder mit genau zwei Notizen. Nimm eines als Drehpunkt und such in seiner Zeile, seiner Spalte und seinem Block nach zwei Flügeln: Jeder hat eine Ziffer des Drehpunkts, und beide haben dieselbe dritte Ziffer.",
    yellow: "Der Drehpunkt",
    green: "Die Flügel",
  },
  "unique-rectangle": {
    summary: "Vier Ecken, die zwei Lösungen zulassen würden",
    idea: "Ein gutes Rätsel hat nur eine Lösung. Stell dir vier Felder in zwei Zeilen, zwei Spalten und zwei Blöcken vor, in denen am Ende nur dieselben zwei Ziffern stehen könnten, zum Beispiel 4 und 9. Würdest du die 4en und 9en vertauschen, hättest du eine zweite Lösung. Das kann nicht sein, also muss in mindestens einem der vier Felder eine andere Ziffer stehen.",
    limit: "Nutze es nur im klassischen Sudoku. In den anderen Spielmodi kann die zusätzliche Regel den Tausch verbieten, also gibt es vielleicht gar keine zweite Lösung.",
    spot: "Suche ein Rechteck in genau zwei Blöcken, dessen Ecken dieselben zwei Notizen haben. Wenn drei Ecken sonst nichts haben, fallen beide Ziffern aus der vierten weg. Wenn zwei Ecken noch andere Notizen haben, muss eine davon stimmen, und das kann weitere Notizen ausschließen.",
    yellow: "Die gleichen Notizen",
    green: "Eine davon stimmt",
  },
  "xyz-wing": {
    summary: "Ein XY-Wing, dessen mittleres Feld eine dritte Notiz hat",
    idea: "Der Drehpunkt hat drei Notizen, zum Beispiel 1, 2 und 3. Ein Flügel hat 1 und 3, der andere 2 und 3. Ist der Drehpunkt 1 oder 2, muss einer der Flügel 3 sein, und sonst ist der Drehpunkt selbst 3. Eines der drei Felder ist also immer 3, und ein Feld, das alle drei sieht (also mit jedem eine Zeile, eine Spalte oder einen Block teilt), kann es nicht sein.",
    spot: "Suche ein Feld mit drei Notizen. Im klassischen Sudoku liegt ein Flügel in seinem Block und der andere außerhalb, in seiner Zeile oder Spalte. Die Notizen, die wegfallen, liegen im Block auf der Linie zum äußeren Flügel. In den anderen Spielmodi prüfst du jedes Feld, das den Drehpunkt und beide Flügel sieht.",
    yellow: "Der Drehpunkt",
    green: "Die Flügel",
  },
  swordfish: {
    summary: "Ein X-Wing mit drei Zeilen und drei Spalten",
    idea: "Ein X-Wing, eine Nummer größer. Verfolge eine Ziffer, die in drei Zeilen nur Plätze in denselben drei Spalten hat. Jede der drei Zeilen braucht die Ziffer in einer anderen Spalte, also füllen sie zusammen alle drei. Sonst kann sie nirgends in diesen Spalten stehen.",
    spot: "Nimm eine Ziffer und finde die Zeilen, in denen sie zwei oder drei Plätze hat. Schau, ob drei dieser Zeilen mit drei Spalten auskommen. Eine Zeile braucht nicht in allen drei einen Platz, und es geht auch mit vertauschten Zeilen und Spalten.",
  },
  "w-wing": {
    summary: "Zwei gleiche Paare, durch eine Brücke verbunden",
    idea: "Zwei Felder haben dieselben zwei Notizen, zum Beispiel 1 und 2, sehen sich aber nicht: Sie teilen keine Zeile, keine Spalte und keinen Block. Anderswo bleiben in einer Zeile, einer Spalte oder einem Block nur zwei Plätze für die 1, und jeder dieser Plätze sieht eines der zwei Felder. An einem der Plätze steht die 1, also muss das Feld, das er sieht, die 2 sein. Mindestens eines der zwei Felder ist also 2, und ein Feld, das beide sieht, kann es nicht sein.",
    spot: "Finde zwei weit voneinander entfernte Felder mit denselben zwei Notizen. Suche dann eine Zeile, eine Spalte oder einen Block mit nur zwei Plätzen für eine der Ziffern, je einen in Sicht jedes Felds. Denk an ein W: Die zwei Felder sind die äußeren Spitzen, und die Brücke verbindet sie in der Mitte.",
    yellow: "Die Brücke",
    green: "Die zwei Felder",
  },
  "simple-coloring": {
    summary: "Zwei Farben für eine Ziffer, und nur eine Farbe stimmt",
    idea: "Verfolge eine Ziffer. Wenn eine Zeile, eine Spalte oder ein Block nur zwei Plätze für sie hat, stimmt einer davon und der andere nicht, also gib ihnen zwei verschiedene Farben. Mach von Platz zu Platz so weiter. Am Ende stimmt eine ganze Farbe und die andere ist falsch, auch wenn du nicht weißt, welche.",
    spot: "Such dir eine Ziffer mit vielen Paaren von Plätzen aus, schalte „Farbe“ ein und färbe an ihnen entlang. Teilen zwei Plätze derselben Farbe eine Zeile, eine Spalte oder einen Block, ist diese Farbe falsch und fällt ganz weg. Teilt ein anderes Feld mit beiden Farben eine Zeile, eine Spalte oder einen Block, kann es die Ziffer nicht haben, weil eine der beiden stimmt.",
    yellow: "Die eine Farbe",
    green: "Die andere Farbe",
  },
  "bug-plus-one": {
    summary: "Ein Feld bewahrt das Rätsel vor zwei Lösungen",
    idea: "BUG steht für bivalue universal grave: Jedes leere Feld hat genau zwei Notizen, und jede Ziffer hat überall, wo sie fehlt, genau zwei Plätze. So ein Rätsel hat nie nur eine Lösung. Wenn also ein einziges Feld eine dritte Notiz hat, hält genau diese Notiz das Rätsel eindeutig, und sie muss die Antwort sein.",
    limit: "Nutze es nur im klassischen Sudoku. In den anderen Spielmodi kann die zusätzliche Regel dafür sorgen, dass so ein Rätsel nur eine Lösung hat.",
    spot: "Achte gegen Ende darauf, wenn jedes leere Feld zwei Notizen hat, nur eines hat drei. Finde in diesem Feld die Ziffer, die in seiner Zeile, seiner Spalte oder seinem Block dreimal vorkommt. Diese Ziffer gehört in das Feld.",
    yellow: "Die Ziffer, die dreimal vorkommt",
  },
  jellyfish: {
    summary: "Ein Schwertfisch mit vier Zeilen und vier Spalten",
    idea: "Ein Schwertfisch, eine Nummer größer. Verfolge eine Ziffer, die in vier Zeilen nur Plätze in denselben vier Spalten hat. Jede der vier Zeilen braucht die Ziffer in einer anderen Spalte, also füllen sie zusammen alle vier. Sonst kann sie nirgends in diesen Spalten stehen.",
    spot: "Sie ist selten, also versuch es damit, wenn kleinere Muster nicht mehr helfen. Nimm eine Ziffer, finde die Zeilen, in denen sie zwei bis vier Plätze hat, und schau, ob vier davon mit vier Spalten auskommen. Es geht auch mit vertauschten Zeilen und Spalten.",
  },
  "xy-chain": {
    summary: "Eine Kette von Feldern mit je zwei Notizen, die eine Ziffer weitergibt",
    idea: "Jedes Feld der Kette hat zwei Notizen, sieht das nächste Feld und teilt eine Ziffer mit ihm. Angenommen, die Kette beginnt und endet mit einer 5. Ist das erste Feld nicht 5, nimmt es seine andere Ziffer, die drängt das nächste Feld zu seiner anderen Ziffer, und so weiter, bis das letzte Feld 5 wird. Eines der zwei Enden ist also 5, und ein Feld, das beide sieht (also mit jedem eine Zeile, eine Spalte oder einen Block teilt), kann es nicht sein.",
    spot: "Achte nur auf Felder mit zwei Notizen. Beginne bei einem davon und frag dich: Wenn es nicht diese Ziffer ist, was folgt daraus? Geh immer weiter zu einem Feld in Sicht, bis am anderen Ende dieselbe Ziffer herauskommt. Ein XY-Wing ist so eine Kette mit nur drei Feldern.",
    yellow: "Die Kette",
    green: "Ihre zwei Enden",
  },
};
