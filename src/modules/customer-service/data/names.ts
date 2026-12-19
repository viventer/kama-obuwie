/**
 * First names that belong to one sex, for "Pani" and "Pan" (F10 spec §7). Lower case. A name that is not here gives
 * "Państwo".
 *
 * Source: dane.gov.pl, dataset 1667, the first names of living people in the PESEL register as of 2026-01-20 (resources
 * 1159669 men and 1159670 women), downloaded on 2026-12-19. Made once by a script that is not kept: names with at least
 * 500 people of the sex, without names that have over 1% of their people in the other list and without anything but
 * letters. This is 643 names of women (98% of women) and 666 of men (97% of men).
 */
const names = (list: string): ReadonlySet<string> =>
  new Set(list.trim().split(/\s+/));

export const FEMALE_NAMES = names(`
abigail ada adela adelajda adelina adriana adrianna agata agnes agnieszka aida aksana albina aldona aleksandra alena
alesia alevtyna alexandra alfreda aliaksandra alice alicia alicja alina aliona alisa alla alma alona amalia amanda
amelia amina amira amy ana anastasia anastasiia anastasiya anastazja andriana andżelika aneta anetta angela angelica
angelika angelina anhelina ania aniela anika anita anna antonia antonina anzhela anzhelika apolonia ariadna ariana
arianna arina arleta arletta aryna aurelia aurora balbina barbara beata benedykta benita berenika bernadeta
bernadetta bernarda bernardeta bernardyna berta bianca bianka blandyna blanka bogdana bogna bogumiła bogusława
bohdana bolesława bozhena bożena bożenna bronisława brygida carmen carolina caroline catherine cecylia celestyna
celina charlotte chiara chloe christina christine clara claudia cristina czesława dagmara dagna dajana dalia dana
daniela danuta daria dariia darina darya daryna diana dina dobrawa dobrochna dobrosława domicela dominika donata
dorota dziyana dżesika ecaterina edeltrauda edwarda edyta ekaterina ela elena eleonora elfryda eliana elina elisa
elisabeth eliza elizabeth elizaveta ella elmira elvira elwira elza elżbieta emanuela emila emilia emiliia emily emma
erika erna eryka estera eugenia eulalia eunika eva evelina ewa ewelina fatima faustyna felicja feliksa filomena
florentyna francesca franciszka gabriela gabriella gabryela gaia gaja galina galyna ganna genowefa gerda gertruda
giulia gizela gloria gracjana grażyna greta halina halyna hana hanka hanna hannah helena helga henryka hildegarda
honorata iana ida idalia iga ilona ina ines inesa inez inga ingeborga ingrid inha inka inna irena irina irma
irmgarda irmina iryna isabel isabella isabelle iuliia ivanna iwona iwonna iza izabela izabella jacqueline jadwiga
jagna jagoda jana janina jarosława jasmina jasmine jaśmina jennifer jesika jessica jessika joanna jolanta jowita
judyta julia juliana julianna julita julitta justyna józefa józefina kaja kalina kamila kamilla karin karina
karolina karyna kasandra katarzyna katerina kateryna katharina katherine katsiaryna kazimiera khrystyna kinga kira
klara klaudia klaudyna klementyna konstancja kornela kornelia kristina krystsina krystyna krzysztofa ksenia kseniia
kseniya kunegunda laila lara larisa larysa laura layla lea leila lena leokadia leonarda leonia leontyna lesia lesya
lesława letycja leyla lia liana lidia lidiia ligia lila lili lilia liliana lilianna liliia liliya lilla lilly lily
lina linda lisa liubov liudmila liudmyla livia liwia liza lizaveta longina luba lubomira lucia lucja lucy lucyna
ludmila ludmiła ludwika luisa luiza luna lyubov lyudmyla magda magdalena maia maiia maja majka malina malwina
manuela marcela marcelina marcjanna margaret margareta margarita margaryta marharyta maria mariam mariana marianna
marie marieta marietta mariia marija marika marina mariola marita mariya marlena marta martha martina martyna mary
maryia maryla maryna marzanna marzena marzenna matilda matylda maya małgorzata melania melanie melaniia melisa
melissa mia michaela michalina michelle mieczysława miia mila milana milena mira miranda mirela mirella miriam
miroslava mirosława miłosława monica monika mylana myroslava nadia nadiia nadiya nadzeya nadzieja naomi nastassia
nastia natalia natalie nataliia nataliya natallia natalya natasha natasza nathalie nel nela nelia nell nella nelli
nelly neonila nicol nicole nikol nikola nikoleta nikoletta nikolina nina noemi oksana oktawia ola oleksandra olena
olesia olga olha olimpia olivia oliviia oliwia oriana oryna orysia otylia oxana palina pamela patricia patrycja
paula paulina pelagia pola polina raisa ramona regina rehina renata rita roksana roksolana romana romualda roxana
roza rozalia ruslana ruta rymma ryszarda róża sabina sabrina salomea samanta samira sandra sara sarah selena
seweryna silvia simona snizhana sofia sofiia sofija sofiya solomiia sonia sophia sophie stanislava stanisława
stefania stefaniia stella susanna svetlana sviatlana svitlana swietłana sybilla sylvia sylwia sława sławomira taisa
taisiia tamar tamara tamila tatiana tatsiana tatyana tekla teodora teodozja teofila teresa tereza tetiana tetyana
tina tola uliana ulyana urszula valentina valentyna valeria valeriia valeryia valiantsina vanessa varvara vasylyna
vera veranika veronica veronika victoria viktoria viktoriia viktoriya viktoryia violeta violetta vira vita vitaliia
vitalina vivien vlada vladyslava volha wacława walentyna waleria wanda wanesa wanessa weronika wiera wiesława
wiktoria wioleta wioletta wirginia władysława yael yana yanina yaroslava yaryna yauheniya yelizaveta yelyzaveta yeva
yevanhelina yevheniia yulia yuliana yuliia yuliya yustyna zdzisława zenobia zenona zhanna zinaida zlata zoe zofia
zoia zoja zoriana zoya zuzanna zyta łucja żaklina żaneta żanetta
`);

export const MALE_NAMES = names(`
aaron abdul abdullah adam adolf adrian ahmad ahmed ahmet alan albert alberto albin aleh alejandro aleks aleksander
aleksandr aleksandre aleksei aleksy alessandro alexander alexandr alexandre alexandru alexei alexey alfons alfred
ali aliaksandr aliaksei alisher allan alojzy alon amadeusz amir anatol anatoli anatolie anatolii anatoliy andreas
andrei andres andrew andrey andrian andrii andriy andrzej andré angelo anthony anton antoni antonio arkadii
arkadiusz arman armen arnold aron arsen arseni arsenii artem artemii arthur artiom artsem artsiom artur august
augustyn aureliusz avtandil axel bartek bartosz bartłomiej bastian bazyli beka ben benedykt beniamin benjamin benon
bernard bogdan bogumił bogusz bogusław bohdan bolesław bonifacy boris borys brajan brandon brayan brian bronisław
bruno brunon bryan błażej carlos casper cezary charles christian christoph christopher chrystian colin constantin
cristian cyprian cyryl czesław damian damir daniel daniil danil danilo danyil danylo dariusz david davide davit
daviti davyd dawid demian denis dennis denys diego dieter dimitri dionizy dmitri dmitrii dmitry dmytrii dmytro
dominic dominik donat dorian dumitru dymitr dzianis dzmitry edgar edmund eduard eduardo edward edwin egor eldar
elias eliasz eligiusz elvin emanuel emil emilian emir emmanuel emre eric erik ernest erwin eryk ethan eugeniusz
euzebiusz evgenii ewald fabian fabio federico fedir felicjan feliks felix ferdynand fernando filip florian francesco
francisco franciszek franek frank fryderyk gabriel gela georg george gerard gerhard gheorghe ginter giorgi giovanni
giuseppe gleb gniewko gniewomir gocha gracjan gregory grzegorz gustavo gustaw guy hans harald hasan helmut henadzi
hennadii henry henryk heorhii herbert herman heronim hieronim hleb hlib hordii horst hryhorii hubert hugo ian
iaroslav ibrahim ievgen ignacy igor ihar ihor illia illya ilya ion irakli ireneusz ismail iurie iurii ivan ivo iwan
iwo izydor jacek jacenty jack jacob jakob jakub james jan janusz jaromir jarosław jason javier jeremi jeremiasz
jerzy jesus joachim joel johannes john jonas jonasz jonatan jonathan jorge jose josef joseph joshua julian juliusz
jurij justin józef jędrzej kacper kajetan kamil kanstantsin karim karl karol kasjan kasper kaspian kazimierz kevin
kewin kiril kirill kiryl klaudiusz klaus klemens koba konrad konstantin konstanty kordian kornel korneliusz kosma
kostiantyn kristian kryspin krystian krzesimir krzysztof ksawery ksawier kuba kurt kyryl kyrylo lasha leanid lech
lechosław leo leon leonard leonardo leonid leopold leszek lesław lev levan levani lew liam liubomyr longin lorenzo
louis lubomir lucas lucjan ludwik luis luka lukas lukian maciej makar maks maksim maksym maksymilian malkhaz mamuka
manfred manuel marat marc marcel marceli marcelo marcin marco marcus marek marian mario marius mariusz mark markiian
marko markus martin mateo mateusz matsvei matteo matthew matthias matvii matviy maurycy maxim maximilian maxymilian
md mehmet michael michał mieczysław mieszko miguel mihail mikalai mike mikhail mikheil mikita mikołaj milan miron
miroslav mirosław miłosz mohamed mohammad mohammed muhammad muhammed murat mustafa mykhailo mykhaylo mykola mykyta
myron myroslav natan nataniel nathan nathaniel nazar nazarii nestor nicholas nicolae nicolai nicolas nikodem nikolai
nikolas nikolay nikoloz norbert oktawian olaf oleg oleh oleksander oleksandr oleksii oleksiy olgierd oliver olivier
oliwer oliwier omar orest oscar oskar ostap paata pablo pascal patrick patrik patrycjusz patryk paul pavel pavlo
paweł pedro peter petr petro petru philip philipp piotr platon przemysław radomir radosław rafael rafał rajmund
raman raul remigiusz renat ricardo richard robert roberto roch rodion roger roland roman romuald ronald rostyslav
ruben rudolf ruslan rustam ryan ryszard samir samuel santiago sebastian semen sergei sergey serghei sergii sergio
sergiu sergiusz sergiy serhii serhiy seweryn shalva shota siarhei simon stanislau stanislav stanisław stefan stepan
stephen steven sviatoslav sylwester szczepan szymon sławomir tadeusz taras teodor teofil theo thomas timothy timur
tobias tobiasz tomas tomasz tornike tristan tsimafei tymofii tymon tymoteusz tymur tytus uladzimir uladzislau vadim
vadym vadzim valentin valentyn valerii valeriu valeriy valery valiantsin vasil vasile vasili vasyl veaceslav
veniamin viachaslau viacheslav victor viktar viktor vincent vitali vitalie vitalii vitaliy vladimir vladislav
vladyslav volodymyr vsevolod vyacheslav wacław waldemar walenty walerian walter wawrzyniec werner wiesław wiktor
wilhelm william wincent wincenty wit witold wojciech wolfgang władysław włodzimierz xavier yahor yakiv yaraslau
yaroslav yauhen yauheni yegor yehor yevgen yevhen yevhenii yosyp yurii yuriy yury yusuf zachariasz zachary zakhar
zaza zbigniew zbyszek zbyszko zbysław zdzisław zenon ziemowit zurab zygfryd zygmunt ömer łucjan łukasz
`);
