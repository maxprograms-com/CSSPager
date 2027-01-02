/*******************************************************************************
 * Copyright (c) 2026-2027 Maxprograms.
 *
 * This program and the accompanying materials
 * are made available under the terms of the Eclipse Public License 1.0
 * which accompanies this distribution, and is available at
 * https://www.eclipse.org/org/documents/epl-v10.html
 *
 * Contributors:
 *     Maxprograms - initial API and implementation
 *******************************************************************************/

const KERNEL: ReadonlyArray<string> = [
    "\\catcode`\\@=11",
    "\\let\\bgroup={ \\let\\egroup=}",
    "\\newcount\\m@ne \\m@ne=-1 \\chardef\\@ne=1 \\chardef\\tw@=2 \\chardef\\active=13 \\mathchardef\\@M=10000 \\newdimen\\z@",
    "\\def\\@empty{}\\def\\null{\\hbox{}}",
    "\\long\\def\\@firstofone#1{#1}",
    "\\long\\def\\@firstoftwo#1#2{#1}\\long\\def\\@secondoftwo#1#2{#2}",
    "\\long\\def\\@gobble#1{}\\def\\@nameuse#1{\\csname #1\\endcsname}\\def\\strip@prefix#1>{}\\def\\MessageBreak{^^J}",
    "\\edef\\@backslashchar{\\expandafter\\@gobble\\string\\\\}",
    "\\let\\@xp\\expandafter \\let\\@nx\\noexpand \\let\\protect\\relax",
    "\\def\\protected@edef{\\edef}",
    "\\def\\@namedef#1{\\expandafter\\def\\csname#1\\endcsname}",
    "\\long\\def\\@ifundefined#1{\\expandafter\\ifx\\csname#1\\endcsname\\relax\\expandafter\\@firstoftwo\\else\\expandafter\\@secondoftwo\\fi}",
    "\\long\\def\\@ifnextchar#1#2#3{\\let\\reserved@d=#1\\def\\reserved@a{#2}\\def\\reserved@b{#3}\\futurelet\\@let@token\\@ifnch}",
    "\\def\\@ifnch{\\ifx\\@let@token\\@sptoken\\let\\reserved@c\\@xifnch\\else\\ifx\\@let@token\\reserved@d\\let\\reserved@c\\reserved@a"
        + "\\else\\let\\reserved@c\\reserved@b\\fi\\fi\\reserved@c}",
    "\\def\\:{\\@xifnch} \\expandafter\\def\\: {\\futurelet\\@let@token\\@ifnch}",
    "\\let\\kernel@ifnextchar\\@ifnextchar",
    "\\def\\@ifstar#1{\\@ifnextchar*{\\@firstoftwo{#1}}}",
    "\\long\\def\\@testopt#1#2{\\kernel@ifnextchar[{#1}{#1[{#2}]}}",
    "\\def\\@gobbleopt[#1]{}",
    "\\def\\space{ }\\def\\PackageError#1#2#3{\\@latexerror{#2}}",
    "\\let\\@@italiccorr=\\/\\skipdef\\skip@=0 \\countdef\\count@=255 ",
    "\\newtoks\\KV@toks@",
    "\\long\\def\\setkeys#1#2{\\def\\KV@prefix{KV@#1@}\\let\\@tempc\\relax\\KV@do#2,\\relax,}",
    "\\long\\def\\KV@do#1,{\\ifx\\relax#1\\@empty\\else\\KV@split#1==\\relax\\expandafter\\KV@do\\fi}",
    "\\long\\def\\KV@split#1=#2=#3\\relax{\\KV@@sp@def\\@tempa{#1}\\ifx\\@tempa\\@empty\\else\\expandafter\\let\\expandafter\\@tempc"
        + "\\csname\\KV@prefix\\@tempa\\endcsname\\ifx\\@tempc\\relax\\KV@errx{\\@tempa\\space undefined}\\else\\ifx\\@empty#3\\@empty\\KV@default"
        + "\\else\\KV@@sp@def\\@tempb{#2}\\expandafter\\@tempc\\expandafter{\\@tempb}\\relax\\fi\\fi\\fi}",
    "\\def\\KV@default{\\expandafter\\let\\expandafter\\@tempb\\csname\\KV@prefix\\@tempa @default\\endcsname\\ifx\\@tempb\\relax"
        + "\\KV@err{No value specified for \\@tempa}\\else\\@tempb\\relax\\fi}",
    "\\def\\KV@errx#1{\\PackageError{keyval}{#1}\\@ehc}\\let\\KV@err\\KV@errx",
    "\\def\\@tempa#1{\\long\\def\\KV@@sp@def##1##2{\\futurelet\\KV@tempa\\KV@@sp@d##2\\@nil\\@nil#1\\@nil\\relax##1}\\def\\KV@@sp@d{\\ifx\\KV@tempa\\@sptoken"
        + "\\expandafter\\KV@@sp@b\\else\\expandafter\\KV@@sp@b\\expandafter#1\\fi}\\long\\def\\KV@@sp@b#1##1 \\@nil{\\KV@@sp@c##1}}\\@tempa{ }",
    "\\long\\def\\KV@@sp@c#1\\@nil#2\\relax#3{\\KV@toks@{#1}\\edef#3{\\the\\KV@toks@}}",
    "\\def\\define@key#1#2{\\@ifnextchar[{\\KV@def{#1}{#2}}{\\long\\@namedef{KV@#1@#2}####1}}",
    "\\def\\KV@def#1#2[#3]{\\long\\@namedef{KV@#1@#2@default\\expandafter}\\expandafter{\\csname KV@#1@#2\\endcsname{#3}}\\long\\@namedef{KV@#1@#2}##1}",
    "\\def\\m@th{\\mathsurround\\z@}",
    "\\let\\mathgroup\\fam \\def\\operator@font{\\mathgroup\\z@}",
    "\\def\\@currentlabel{}\\def\\@currenvir{}\\def\\@currenvline{}\\def\\ignorespacesafterend{}",
    "\\def\\newlength#1{\\newskip#1}",
    "\\def\\setlength#1#2{#1#2\\relax}",
    "\\def\\addtolength#1#2{\\advance#1#2\\relax}",
    "\\def\\@nocounterr#1{\\@latexerror{No counter '#1' defined}}",
    "\\def\\@ctrerr{\\@latexerror{Counter too large}}",
    "\\def\\newcounter#1{\\expandafter\\@ifdefinable\\csname c@#1\\endcsname{\\@definecounter{#1}}\\@ifnextchar[{\\@newctr{#1}}{}}",
    "\\def\\@newctr#1[#2]{\\@ifundefined{c@#2}{\\@nocounterr{#2}}{\\@addtoreset{#1}{#2}}}",
    "\\def\\@definecounter#1{\\expandafter\\newcount\\csname c@#1\\endcsname\\setcounter{#1}\\z@"
        + "\\global\\expandafter\\let\\csname cl@#1\\endcsname\\@empty"
        + "\\global\\expandafter\\let\\csname p@#1\\endcsname\\@empty"
        + "\\expandafter\\gdef\\csname the#1\\expandafter\\endcsname\\expandafter{\\expandafter\\@arabic\\csname c@#1\\endcsname}}",
    "\\def\\@addtoreset#1#2{\\expandafter\\@cons\\csname cl@#2\\endcsname{{#1}}}",
    "\\def\\@cons#1#2{\\begingroup\\let\\@elt\\relax\\xdef#1{#1\\@elt #2}\\endgroup}",
    "\\def\\setcounter#1#2{\\@ifundefined{c@#1}{\\@nocounterr{#1}}{\\global\\csname c@#1\\endcsname#2\\relax}}",
    "\\def\\addtocounter#1#2{\\@ifundefined{c@#1}{\\@nocounterr{#1}}{\\global\\advance\\csname c@#1\\endcsname #2\\relax}}",
    "\\def\\stepcounter#1{\\addtocounter{#1}\\@ne\\begingroup\\let\\@elt\\@stpelt\\csname cl@#1\\endcsname\\endgroup}",
    "\\def\\@stpelt#1{\\global\\csname c@#1\\endcsname\\m@ne\\stepcounter{#1}}",
    "\\def\\refstepcounter#1{\\stepcounter{#1}\\protected@edef\\@currentlabel{\\csname p@#1\\endcsname\\csname the#1\\endcsname}}",
    "\\def\\value#1{\\csname c@#1\\endcsname}",
    "\\def\\arabic#1{\\expandafter\\@arabic\\csname c@#1\\endcsname}",
    "\\def\\roman#1{\\expandafter\\@roman\\csname c@#1\\endcsname}",
    "\\def\\Roman#1{\\expandafter\\@Roman\\csname c@#1\\endcsname}",
    "\\def\\alph#1{\\expandafter\\@alph\\csname c@#1\\endcsname}",
    "\\def\\Alph#1{\\expandafter\\@Alph\\csname c@#1\\endcsname}",
    "\\def\\@arabic#1{\\number#1}",
    "\\def\\@roman#1{\\romannumeral#1}",
    "\\def\\@Roman#1{\\expandafter\\@slowromancap\\romannumeral#1@}",
    "\\def\\@slowromancap#1{\\ifx @#1\\else\\if i#1I\\else\\if v#1V\\else\\if x#1X\\else\\if l#1L\\else\\if c#1C\\else\\if d#1D\\else\\if m#1M"
        + "\\fi\\fi\\fi\\fi\\fi\\fi\\fi\\expandafter\\@slowromancap\\fi}",
    "\\def\\@alph#1{\\ifcase#1\\or a\\or b\\or c\\or d\\or e\\or f\\or g\\or h\\or i\\or j\\or k\\or l\\or m\\or n\\or o\\or p\\or q\\or r\\or s"
        + "\\or t\\or u\\or v\\or w\\or x\\or y\\or z\\else\\@ctrerr\\fi}",
    "\\def\\@Alph#1{\\ifcase#1\\or A\\or B\\or C\\or D\\or E\\or F\\or G\\or H\\or I\\or J\\or K\\or L\\or M\\or N\\or O\\or P\\or Q\\or R\\or S"
        + "\\or T\\or U\\or V\\or W\\or X\\or Y\\or Z\\else\\@ctrerr\\fi}",
    "\\newcounter{equation}\\def\\theequation{\\@arabic\\c@equation}",
    "\\newcounter{parentequation}",
    "\\newcounter{MaxMatrixCols}\\setcounter{MaxMatrixCols}{10}",
    "\\def\\begin#1{\\begingroup\\def\\@currenvir{#1}\\edef\\@currenvline{\\the\\inputlineno}\\@ifundefined{#1}{\\@envundefined{#1}}{\\csname #1\\endcsname}}",
    "\\def\\end#1{\\csname end#1\\endcsname\\@checkend{#1}\\endgroup}",
    "\\def\\@checkend#1{\\def\\reserved@b{#1}\\ifx\\@currenvir\\reserved@b\\else\\@badend{#1}\\fi}",
    "\\def\\[{\\relax\\ifmmode\\@badmath\\else$$\\fi}",
    "\\def\\]{\\relax\\ifmmode$$\\else\\@badmath\\fi}",
    "\\def\\({\\relax\\ifmmode\\@badmath\\else$\\fi}",
    "\\def\\){\\relax\\ifmmode\\ifinner$\\else\\@badmath\\fi\\else\\@badmath\\fi}",
    "\\def\\displaymath{\\[}\\def\\enddisplaymath{\\]}",
    "\\def\\math{\\(}\\def\\endmath{\\)}",
    "\\def\\nobreak{\\penalty\\@M}\\def\\allowbreak{\\penalty\\z@}",
    "\\def\\displaybreak{\\@ifnextchar[\\@gobbleopt\\relax}\\def\\allowdisplaybreaks{\\@ifnextchar[\\@gobbleopt\\relax}",
    "\\def\\hspace{\\@ifstar\\@hspace\\@hspace}\\def\\@hspace#1{\\hskip#1\\relax}",
    "\\def~{\\nobreakspace{}}",
    "\\def\\{{\\ifmmode\\lbrace\\else\\char\"7B \\fi}\\def\\}{\\ifmmode\\rbrace\\else\\char\"7D \\fi}",
    "\\chardef\\&=`\\& \\chardef\\%=`\\% \\chardef\\#=`\\# \\def\\_{\\char\"5F }",
    "\\def\\${\\ifmmode\\mathdollar\\else\\char\"24 \\fi}",
    "\\def\\S{\\ifmmode\\mathsection\\else\\char\"A7 \\fi}\\def\\P{\\ifmmode\\mathparagraph\\else\\char\"B6 \\fi}",
    "\\def\\dag{\\ifmmode\\dagger\\else\\char\"2020 \\fi}\\def\\ddag{\\ifmmode\\ddagger\\else\\char\"2021 \\fi}",
    "\\def\\pounds{\\ifmmode\\mathsterling\\else\\char\"A3 \\fi}\\def\\textellipsis{\\char\"2026 }",
    "\\long\\def\\ensuremath#1{\\ifmmode#1\\else$\\m@th#1$\\fi}",
    "\\def\\textrm#1{\\ifmmode\\expandafter\\text\\else\\expandafter\\@firstofone\\fi{{\\rmfamily#1}}}",
    "\\def\\textsf#1{\\ifmmode\\expandafter\\text\\else\\expandafter\\@firstofone\\fi{{\\sffamily#1}}}",
    "\\def\\texttt#1{\\ifmmode\\expandafter\\text\\else\\expandafter\\@firstofone\\fi{{\\ttfamily#1}}}",
    "\\def\\textmd#1{\\ifmmode\\expandafter\\text\\else\\expandafter\\@firstofone\\fi{{\\mdseries#1}}}",
    "\\def\\textbf#1{\\ifmmode\\expandafter\\text\\else\\expandafter\\@firstofone\\fi{{\\bfseries#1}}}",
    "\\def\\textup#1{\\ifmmode\\expandafter\\text\\else\\expandafter\\@firstofone\\fi{{\\upshape#1}}}",
    "\\def\\textit#1{\\ifmmode\\expandafter\\text\\else\\expandafter\\@firstofone\\fi{{\\itshape#1}}}",
    "\\def\\textsl#1{\\ifmmode\\expandafter\\text\\else\\expandafter\\@firstofone\\fi{{\\slshape#1}}}",
    "\\def\\textsc#1{\\ifmmode\\expandafter\\text\\else\\expandafter\\@firstofone\\fi{{\\scshape#1}}}",
    "\\def\\textnormal#1{\\ifmmode\\expandafter\\text\\else\\expandafter\\@firstofone\\fi{{\\normalfont#1}}}",
    "\\def\\emph#1{\\ifmmode\\expandafter\\text\\else\\expandafter\\@firstofone\\fi{{\\em#1}}}"
];

const MATH: ReadonlyArray<string> = [
    "\\let\\@@over\\over \\let\\@@atop\\atop \\let\\@@above\\above",
    "\\let\\@@overwithdelims\\overwithdelims \\let\\@@atopwithdelims\\atopwithdelims \\let\\@@abovewithdelims\\abovewithdelims",
    "\\def\\primfrac#1{\\@foreigncommand{#1}\\csname @@#1\\endcsname}",
    "\\def\\over{\\primfrac{over}}\\def\\atop{\\primfrac{atop}}\\def\\above{\\primfrac{above}}",
    "\\def\\overwithdelims{\\primfrac{overwithdelims}}\\def\\atopwithdelims{\\primfrac{atopwithdelims}}",
    "\\def\\abovewithdelims{\\primfrac{abovewithdelims}}",
    "\\def\\choose{\\@@atopwithdelims()}\\def\\brack{\\@@atopwithdelims[]}\\def\\brace{\\@@atopwithdelims\\{\\}}",
    "\\def\\frac#1#2{{\\begingroup#1\\endgroup\\@@over#2}}",
    "\\def\\genfrac#1#2#3#4{\\def\\@tempa{#1#2}\\edef\\@tempb{\\@nx\\@genfrac\\@mathstyle{#4}\\csname @@\\ifx @#3@\\ifx\\@tempa\\@empty over"
        + "\\else overwithdelims\\fi\\else\\ifx\\@tempa\\@empty above\\else abovewithdelims\\fi\\fi\\endcsname}\\@tempb{#1#2#3}}",
    "\\def\\@genfrac#1#2#3#4#5{{#1{\\begingroup#4\\endgroup#2#3\\relax#5}}}",
    "\\def\\@mathstyle#1{\\ifx\\@empty#1\\@empty\\relax\\else\\ifcase#1\\displaystyle\\or\\textstyle\\or\\scriptstyle\\else\\scriptscriptstyle\\fi\\fi}",
    "\\def\\dfrac{\\genfrac{}{}{}0}\\def\\tfrac{\\genfrac{}{}{}1}",
    "\\def\\binom{\\genfrac(){0pt}{}}\\def\\dbinom{\\genfrac(){0pt}0}\\def\\tbinom{\\genfrac(){0pt}1}",
    "\\newcommand{\\cfrac}[3][c]{{\\displaystyle\\frac{\\ifx r#1\\hfill\\fi#2\\ifx l#1\\hfill\\fi}{#3}}}",
    "\\def\\leftroot{\\@latexerror{Invalid use of \\string\\leftroot}}\\def\\uproot{\\@latexerror{Invalid use of \\string\\uproot}}",
    "\\def\\sqrt{\\@ifnextchar[\\@sqrt\\sqrtsign}\\def\\@sqrt[#1]{\\root#1\\of}\\def\\root#1\\of{\\@root{#1}}",
    "\\def\\mathstrut{\\vphantom(}",
    "\\DeclareRobustCommand\\skew[3]{{\\muskip\\z@#1mu\\divide\\muskip\\z@\\tw@ \\mkern\\muskip\\z@"
        + "#2{\\mkern-\\muskip\\z@{#3}\\mkern\\muskip\\z@}\\mkern-\\muskip\\z@}{}}",
    "\\long\\def\\@dblarg#1{\\kernel@ifnextchar[{#1}{\\@xdblarg{#1}}}\\long\\def\\@xdblarg#1#2{#1[{#2}]{#2}}",
    "\\def\\MT@nrotarrow#1#2{\\MT@depthof{\\reflectbox{\\rotatebox[origin=c]{90}{$\\m@th#1\\mkern2.22mu #2$}}}{\\hbox{$\\m@th#1\\uparrow$}}"
        + "\\mkern2.3965mu}",
    "\\@ifundefined{nrightarrow}{\\providecommand\\nuparrow{\\PackageError{mathtools}{\\string\\nuparrow\\space is constructed from \\string\\nrightarrow, "
        + "which is not provided. Please load the amssymb package or similar}{}}}{\\providecommand\\nuparrow{\\mathrel{\\mathpalette\\MT@nrotarrow\\nrightarrow}}}",
    "\\@ifundefined{nleftarrow}{\\providecommand\\ndownarrow{\\PackageError{mathtools}{\\string\\ndownarrow\\space is constructed from \\string\\nleftarrow, "
        + "which is not provided. Please load the amssymb package or similar}{}}}{\\providecommand\\ndownarrow{\\mathrel{\\mathpalette\\MT@nrotarrow\\nleftarrow}}}",
    "\\def\\MT@bigtimesscaler#1{\\vcenter{\\hbox{#1$\\m@th\\mkern-2mu\\times\\mkern-2mu$}}}",
    "\\providecommand\\bigtimes{\\mathop{\\mathchoice{\\MT@bigtimesscaler\\huge}{\\MT@bigtimesscaler\\LARGE}{\\MT@bigtimesscaler{}}"
        + "{\\MT@bigtimesscaler\\footnotesize}}\\displaylimits}",
    "\\def\\xmathstrut{\\@dblarg\\xmathstrut@}\\def\\xmathstrut@[#1]#2{\\MT@xmathstrut{#2}{#1}}",
    "\\def\\mathpalette#1#2{\\mathchoice{#1\\displaystyle{#2}}{#1\\textstyle{#2}}{#1\\scriptstyle{#2}}{#1\\scriptscriptstyle{#2}}}",
    "\\def\\tmspace#1#2#3{\\ifmmode\\mskip#1#2\\else\\kern#1#3\\fi\\relax}",
    "\\def\\,{\\tmspace+\\thinmuskip{.1667em}}\\let\\thinspace\\,",
    "\\def\\!{\\tmspace-\\thinmuskip{.1667em}}\\let\\negthinspace\\!",
    "\\def\\medspace{\\tmspace+\\medmuskip{.2222em}}\\def\\negmedspace{\\tmspace-\\medmuskip{.2222em}}",
    "\\def\\;{\\tmspace+\\thickmuskip{.2777em}}\\let\\thickspace\\;",
    "\\def\\negthickspace{\\tmspace-\\thickmuskip{.2777em}}",
    "\\def\\>{\\mskip\\medmuskip}",
    "\\def\\enspace{\\kern.5em }\\def\\enskip{\\hskip.5em\\relax}\\def\\quad{\\hskip1em\\relax}\\def\\qquad{\\hskip2em\\relax}",
    "\\def\\mspace#1{\\mskip#1\\relax}",
    "\\def\\lbrack{[}\\def\\rbrack{]}",
    "\\protected\\def\\lvert{\\Udelimiter 4 0 \"7C }\\protected\\def\\rvert{\\Udelimiter 5 0 \"7C }",
    "\\protected\\def\\lVert{\\Udelimiter 4 0 \"2016 }\\protected\\def\\rVert{\\Udelimiter 5 0 \"2016 }",
    "\\def\\mathellipsis{\\mathinner{\\Umathchar\"0\"0\"2026 }}",
    "\\def\\@cdots{\\mathinner{\\Umathchar\"0\"0\"22EF }}",
    "\\def\\ldots{\\ifmmode\\mathellipsis\\else\\textellipsis\\fi}",
    "\\def\\vdots{\\Umathchar\"0\"0\"22EE }\\def\\ddots{\\mathinner{\\Umathchar\"0\"0\"22F1 }}\\def\\adots{\\mathinner{\\Umathchar\"0\"0\"22F0 }}",
    "\\def\\cdotp{\\Umathchar\"6\"0\"22C5 }\\def\\ldotp{\\Umathchar\"6\"0\"002E }",
    "\\def\\dotsi{\\!\\@cdots}\\let\\dotsb\\cdots \\let\\dotsm\\cdots",
    "\\protected\\def\\cdots{\\mathinner{\\unicodecdots}}",
    "\\protected\\def\\triangle{\\mathord{\\bigtriangleup}}\\protected\\def\\smallint{\\mathop{\\textstyle\\int}\\limits}",
    "\\protected\\def\\smallsetminus{\\mathbin{\\mathpalette\\um@smallsetminus\\relax}}"
        + "\\def\\um@smallsetminus#1{\\rotatebox{135}{\\smash{\\raisebox{-\\height}{$#1\\minus$}}}}",
    "\\long\\def\\underbar{\\ifmmode\\expandafter\\mathunderbar\\else\\expandafter\\@underbar\\fi}"
        + "\\def\\@underbar#1{$\\m@th\\underline{\\smash[b]{\\hbox{#1}}}$}",
    "\\def\\um@legacy#1{\\protected\\def#1{\\@latexerror{Command `\\string#1` is a legacy maths symbol that is not supported by unicode-math.}}}"
        + "\\um@legacy\\arrowvert\\um@legacy\\Arrowvert\\um@legacy\\bracevert",
    "\\protected\\def\\slash{\\ifmmode\\mathslash\\else/\\penalty\\exhyphenpenalty\\fi}",
    "\\newif\\ifum@smallfrac \\um@smallfractrue \\def\\um@frac#1#2{\\ifum@smallfrac\\expandafter\\tfrac\\else\\expandafter\\frac\\fi{#1}{#2}}",
    "\\def\\qopname#1#2#3{\\mathop{#1\\kern\\z@\\operator@font#3}\\csname n#2limits@\\endcsname}",
    "\\let\\nolimits@\\nolimits \\let\\nmlimits@\\displaylimits",
    "\\def\\newmcodes@{\\mathcode`\\'39\\mathcode`\\*42\\mathcode`\\.\"613A\\mathcode`\\-45\\mathcode`\\/47\\mathcode`\\:\"603A\\relax}",
    "\\def\\operatorname{\\@ifstar{\\qopname\\newmcodes@ m}{\\qopname\\newmcodes@ o}}",
    "\\def\\DeclareMathOperator{\\@ifstar{\\@declmathop m}{\\@declmathop o}}",
    "\\long\\def\\@declmathop#1#2#3{\\@ifdefinable{#2}{\\DeclareRobustCommand{#2}{\\qopname\\newmcodes@#1{#3}}}}",
    "\\def\\log{\\qopname\\relax o{log}}\\def\\lg{\\qopname\\relax o{lg}}\\def\\ln{\\qopname\\relax o{ln}}",
    "\\def\\sin{\\qopname\\relax o{sin}}\\def\\arcsin{\\qopname\\relax o{arcsin}}\\def\\sinh{\\qopname\\relax o{sinh}}",
    "\\def\\cos{\\qopname\\relax o{cos}}\\def\\arccos{\\qopname\\relax o{arccos}}\\def\\cosh{\\qopname\\relax o{cosh}}",
    "\\def\\tan{\\qopname\\relax o{tan}}\\def\\arctan{\\qopname\\relax o{arctan}}\\def\\tanh{\\qopname\\relax o{tanh}}",
    "\\def\\cot{\\qopname\\relax o{cot}}\\def\\coth{\\qopname\\relax o{coth}}\\def\\sec{\\qopname\\relax o{sec}}\\def\\csc{\\qopname\\relax o{csc}}",
    "\\def\\arg{\\qopname\\relax o{arg}}\\def\\ker{\\qopname\\relax o{ker}}\\def\\dim{\\qopname\\relax o{dim}}\\def\\hom{\\qopname\\relax o{hom}}",
    "\\def\\exp{\\qopname\\relax o{exp}}\\def\\deg{\\qopname\\relax o{deg}}",
    "\\def\\lim{\\qopname\\relax m{lim}}\\def\\limsup{\\qopname\\relax m{lim\\,sup}}\\def\\liminf{\\qopname\\relax m{lim\\,inf}}",
    "\\def\\max{\\qopname\\relax m{max}}\\def\\min{\\qopname\\relax m{min}}\\def\\sup{\\qopname\\relax m{sup}}\\def\\inf{\\qopname\\relax m{inf}}",
    "\\def\\det{\\qopname\\relax m{det}}\\def\\Pr{\\qopname\\relax m{Pr}}\\def\\gcd{\\qopname\\relax m{gcd}}",
    "\\def\\injlim{\\qopname\\relax m{inj\\,lim}}\\def\\projlim{\\qopname\\relax m{proj\\,lim}}",
    "\\def\\varlimsup{\\mathop{\\overline{\\operator@font lim}}}\\def\\varliminf{\\mathop{\\underline{\\operator@font lim}}}",
    "\\def\\varinjlim{\\mathop{\\underrightarrow{\\operator@font lim}}}\\def\\varprojlim{\\mathop{\\underleftarrow{\\operator@font lim}}}",
    "\\newif\\if@display \\everydisplay{\\@displaytrue}",
    "\\def\\bmod{\\nonscript\\mskip-\\medmuskip\\mkern5mu\\mathbin{\\operator@font mod}\\penalty900\\mkern5mu\\nonscript\\mskip-\\medmuskip}",
    "\\def\\pod#1{\\allowbreak\\if@display\\mkern18mu\\else\\mkern8mu\\fi(#1)}",
    "\\def\\pmod#1{\\pod{{\\operator@font mod}\\mkern6mu#1}}",
    "\\def\\mod#1{\\allowbreak\\if@display\\mkern18mu\\else\\mkern12mu\\fi{\\operator@font mod}\\,\\,#1}",
    "\\def\\colon{\\nobreak\\mskip2mu\\mathpunct{}\\nonscript\\mkern-\\thinmuskip{:}\\mskip6muplus1mu\\relax}",
    "\\def\\iff{\\;\\Longleftrightarrow\\;}\\def\\implies{\\;\\Longrightarrow\\;}\\def\\impliedby{\\;\\Longleftarrow\\;}",
    "\\def\\stackrel#1#2{\\mathrel{\\mathop{#2}\\limits^{#1}}}",
    "\\def\\buildrel#1\\over#2{\\mathrel{\\mathop{\\kern\\z@#2}\\limits^{#1}}}",
    "\\newcommand*\\mathtoolsset[1]{\\setkeys{mathtools}{#1}}",
    "\\def\\MT@truefalseerror{\\PackageError{mathtools}{You have to select either `true' or `false'}{I'll assume you chose `false' for now.}}",
    "\\def\\vcentcolon{\\mathrel{\\mathop\\ordinarycolon}}\\def\\dblcolon{\\Umathchar\"3\"0\"2237 }",
    "\\def\\coloneqq{\\Umathchar\"3\"0\"2254 }\\def\\eqqcolon{\\Umathchar\"3\"0\"2255 }\\def\\Coloneqq{\\Umathchar\"3\"0\"2A74 }",
    "\\def\\coloneq{\\coloneqq}\\def\\eqcolon{\\eqqcolon}\\providecommand*\\Coloneq{\\Coloneqq}",
    "\\providecommand*\\ordinarycolon{:}",
    "\\begingroup\\catcode`\\:=\\active",
    "\\lowercase{\\endgroup\\def\\MT@activatecolon{\\ifnum\\mathcode`\\:=32768\\relax\\let\\ordinarycolon= :\\else\\ifx\\Umathcharnumdef\\@undefined"
        + "\\mathchardef\\ordinarycolon\\mathcode`\\: \\else\\Umathcharnumdef\\ordinarycolon\\Umathcodenum`\\: \\fi\\fi\\let :\\vcentcolon}}",
    "\\newif\\ifMT@centercolon",
    "\\define@key{mathtools}{centercolon}[true]{\\@ifundefined{MT@activecolon@#1}{\\MT@truefalseerror\\@nameuse{MT@activecolon@false}}"
        + "{\\@nameuse{MT@activecolon@#1}}}",
    "\\def\\MT@activecolon@true{\\MT@activatecolon\\ifMT@centercolon\\else\\MT@centercolontrue\\ifx\\Umathcodenum\\@undefined"
        + "\\edef\\MT@activecolon@false{\\mathcode`\\noexpand\\:=\\the\\mathcode`\\:\\relax}\\else"
        + "\\edef\\MT@activecolon@false{\\Umathcode`\\noexpand\\:=\\the\\Umathcodenum`\\:\\relax}\\fi\\mathcode`\\:=32768 \\fi}\\def\\MT@activecolon@false{}",
    "\\providecommand*\\Eqqcolon{=\\mathrel{\\mkern-1.2mu}\\dblcolon}\\providecommand*\\Eqcolon{\\Eqqcolon}",
    "\\providecommand*\\dashcolon{\\mathrel{-}\\mathrel{\\mkern-1.2mu}\\vcentcolon}",
    "\\providecommand*\\colonapprox{\\vcentcolon\\mathrel{\\mkern-1.2mu}\\approx}\\providecommand*\\Colonapprox{\\dblcolon\\mathrel{\\mkern-1.2mu}\\approx}",
    "\\providecommand*\\approxcolon{\\approx\\mathrel{\\mkern-1.2mu}\\vcentcolon}\\providecommand*\\Approxcolon{\\approx\\mathrel{\\mkern-1.2mu}\\dblcolon}",
    "\\providecommand*\\colonsim{\\vcentcolon\\mathrel{\\mkern-1.2mu}\\sim}\\providecommand*\\Colonsim{\\dblcolon\\mathrel{\\mkern-1.2mu}\\sim}",
    "\\providecommand*\\simcolon{\\sim\\mathrel{\\mkern-1.2mu}\\vcentcolon}\\providecommand*\\Simcolon{\\sim\\mathrel{\\mkern-1.2mu}\\dblcolon}",
    "\\providecommand*\\colondash{\\vcentcolon\\mathrel{\\mkern-1.2mu}\\mathrel{-}}\\providecommand*\\Colondash{\\dblcolon\\mathrel{\\mkern-1.2mu}\\mathrel{-}}",
    "\\providecommand*\\Dashcolon{\\mathrel{-}\\mathrel{\\mkern-1.2mu}\\dblcolon}",
    "\\catcode`\\'=13 \\def'{^\\bgroup\\prim@s}\\catcode`\\'=12",
    "\\def\\prim@s{\\prime\\futurelet\\@let@token\\pr@m@s}",
    "\\def\\pr@m@s{\\ifx'\\@let@token\\expandafter\\pr@@@s\\else\\ifx^\\@let@token\\expandafter\\expandafter\\expandafter\\pr@@@t\\else\\egroup\\fi\\fi}",
    "\\def\\pr@@@s#1{\\prim@s}\\def\\pr@@@t#1#2{#2\\egroup}",
    "\\mathcode`\\'=\"8000",
    "\\def\\boxed#1{\\fbox{\\m@th$\\displaystyle#1$}}",
    "\\let\\hm\\bm \\let\\heavysymbol\\hm \\let\\heavymath\\boldmath",
    "\\def\\DeclareBoldMathCommand{\\@testopt\\bm@declare{bold}}\\def\\bm@declare[#1]#2#3{\\gdef#2{\\bm@inversion{#1}{#3}}}",
    "\\def\\bmdefine{\\DeclareBoldMathCommand[bold]}",
    "\\def\\arraystretch{1}",
    "\\def\\pmatrix{\\left(\\matrix}\\def\\endpmatrix{\\endmatrix\\right)}",
    "\\def\\bmatrix{\\left[\\matrix}\\def\\endbmatrix{\\endmatrix\\right]}",
    "\\def\\Bmatrix{\\left\\lbrace\\matrix}\\def\\endBmatrix{\\endmatrix\\right\\rbrace}",
    "\\def\\vmatrix{\\left\\lvert\\matrix}\\def\\endvmatrix{\\endmatrix\\right\\rvert}",
    "\\def\\Vmatrix{\\left\\lVert\\matrix}\\def\\endVmatrix{\\endmatrix\\right\\rVert}",
    "\\def\\@matrixstar[#1]{\\MT@matrix{#1}}",
    "\\@namedef{matrix*}{\\@testopt\\@matrixstar c}\\@namedef{endmatrix*}{\\endMT@matrix}",
    "\\@namedef{pmatrix*}{\\left(\\@testopt\\@matrixstar c}\\@namedef{endpmatrix*}{\\endMT@matrix\\right)}",
    "\\@namedef{bmatrix*}{\\left[\\@testopt\\@matrixstar c}\\@namedef{endbmatrix*}{\\endMT@matrix\\right]}",
    "\\@namedef{Bmatrix*}{\\left\\lbrace\\@testopt\\@matrixstar c}\\@namedef{endBmatrix*}{\\endMT@matrix\\right\\rbrace}",
    "\\@namedef{vmatrix*}{\\left\\lvert\\@testopt\\@matrixstar c}\\@namedef{endvmatrix*}{\\endMT@matrix\\right\\rvert}",
    "\\@namedef{Vmatrix*}{\\left\\lVert\\@testopt\\@matrixstar c}\\@namedef{endVmatrix*}{\\endMT@matrix\\right\\rVert}",
    "\\define@key{mathtools}{smallmatrix-align}{\\def\\MT@smallalign{#1}}\\define@key{mathtools}{smallmatrix-inner-space}{\\def\\MT@smallspace{#1}}",
    "\\setkeys{mathtools}{smallmatrix-align=c,smallmatrix-inner-space=\\,}",
    "\\newenvironment{smallmatrix*}[1][\\MT@smallalign]{\\MT@smallmatrix{#1}}{\\endMT@smallmatrix}",
    "\\def\\MT@fencedsm#1#2#3{\\@ifundefined{#1}{\\newenvironment{#1}{\\@nameuse{#1hook}\\mathopen{}\\mathclose\\bgroup\\left#2\\MT@smallmatrix{c}}"
        + "{\\endMT@smallmatrix\\aftergroup\\egroup\\right#3}}{}\\@ifundefined{#1*}{\\newenvironment{#1*}[1][\\MT@smallalign]{\\@nameuse{#1hook}\\mathopen{}"
        + "\\mathclose\\bgroup\\left#2\\MT@smallmatrix{##1}}{\\endMT@smallmatrix\\aftergroup\\egroup\\right#3}}{}}",
    "\\MT@fencedsm{psmallmatrix}()\\MT@fencedsm{bsmallmatrix}[]\\MT@fencedsm{Bsmallmatrix}\\lbrace\\rbrace\\MT@fencedsm{vsmallmatrix}\\lvert\\rvert"
        + "\\MT@fencedsm{Vsmallmatrix}\\lVert\\rVert",
    "\\def\\cases{\\left\\lbrace\\def\\arraystretch{1.2}\\array{@{}l@{\\quad}l@{}}}\\def\\endcases{\\endarray\\right.}",
    "\\newskip\\z@skip \\def\\ialign{\\everycr{}\\tabskip\\z@skip\\halign}",
    "\\newskip\\hideskip \\hideskip=-1000pt plus 1fill \\def\\hidewidth{\\hskip\\hideskip}",
    "\\def\\alignedspace@left{\\null\\,}",
    "\\let\\LaTeXunderbrace\\underbrace \\let\\LaTeXoverbrace\\overbrace",
    "\\def\\MT@startcases#1#2#3#4{\\left#4\\MT@cases{#2&#1#3}}\\def\\MT@endcases{\\crcr\\endMT@cases}",
    "\\newcommand*\\newcases[6]{\\newenvironment{#1}{\\MT@startcases{#2}{#3}{#4}{#5}}{\\MT@endcases\\right#6}}",
    "\\newcommand*\\renewcases[6]{\\renewenvironment{#1}{\\MT@startcases{#2}{#3}{#4}{#5}}{\\MT@endcases\\right#6}}",
    "\\newcases{dcases}{\\quad}{$\\m@th\\displaystyle##$\\hfil}{$\\m@th\\displaystyle##$\\hfil}{\\lbrace}{.}",
    "\\newcases{dcases*}{\\quad}{$\\m@th\\displaystyle##$\\hfil}{\\ignorespaces##\\unskip\\hfil}{\\lbrace}{.}",
    "\\newcases{rcases}{\\quad}{$\\m@th##$\\hfil}{$\\m@th##$\\hfil}{.}{\\rbrace}",
    "\\newcases{rcases*}{\\quad}{$\\m@th##$\\hfil}{\\ignorespaces##\\unskip\\hfil}{.}{\\rbrace}",
    "\\newcases{drcases}{\\quad}{$\\m@th\\displaystyle##$\\hfil}{$\\m@th\\displaystyle##$\\hfil}{.}{\\rbrace}",
    "\\newcases{drcases*}{\\quad}{$\\m@th\\displaystyle##$\\hfil}{\\ignorespaces##\\unskip\\hfil}{.}{\\rbrace}",
    "\\newcases{cases*}{\\quad}{$\\m@th##$\\hfil}{\\ignorespaces##\\unskip\\hfil}{\\lbrace}{.}",
    "\\def\\substack#1{\\subarray{c}#1\\endsubarray}",
    "\\def\\maketag@@@#1{\\hbox{\\m@th\\normalfont#1}}\\def\\tagform@#1{\\maketag@@@{(\\ignorespaces#1\\unskip\\@@italiccorr)}}",
    "\\newif\\ifMT@showonlyrefs \\newif\\ifMT@showmanualtags",
    "\\DeclareRobustCommand\\eqref[1]{\\ifMT@showonlyrefs\\MT@newlabel{#1}\\fi\\textup{\\tagform@{\\ref{#1}}}}",
    "\\newcommand{\\numberwithin}[3][\\arabic]{\\@ifundefined{c@#2}{\\@nocounterr{#2}}{\\@ifundefined{c@#3}{\\@nocounterr{#3}}"
        + "{\\@addtoreset{#2}{#3}\\@xp\\xdef\\csname the#2\\endcsname{\\@xp\\@nx\\csname the#3\\endcsname .\\@nx#1{#2}}}}}",
    "\\newenvironment{subequations}{\\refstepcounter{equation}\\protected@edef\\theparentequation{\\theequation}"
        + "\\setcounter{parentequation}{\\value{equation}}\\setcounter{equation}{0}\\def\\theequation{\\theparentequation\\alph{equation}}\\ignorespaces}"
        + "{\\setcounter{equation}{\\value{parentequation}}\\ignorespacesafterend}",
    "\\def\\:{\\tmspace+\\medmuskip{.2222em}}",
    "\\newcommand*\\smashoperator[2][lr]{\\MT@smashop{#1}{#2}}",
    "\\newcommand*\\adjustlimits[6]{\\MT@deeper{\\displaystyle#1}{\\displaystyle#4}"
        + "{\\mathop{#1}\\limits#2{#3}\\mathop{#4\\vphantom{\\displaystyle#1}}\\limits#5{\\vphantom{\\MT@cramped\\scriptstyle{#3}}\\smash[t]{\\MT@cramped\\scriptstyle{#6}}}}"
        + "{\\mathop{#1\\vphantom{\\displaystyle#4}}\\limits#2{\\smash[t]{\\MT@cramped\\scriptstyle{#3}}\\vphantom{\\MT@cramped\\scriptstyle{#6}}}\\mathop{#4}\\limits#5{#6}}}",
    "\\newcommand\\vdotswithin[1]{{\\mathmakebox[\\widthof{\\ensuremath{{}#1{}}}][c]{{\\vdots}}}}",
    "\\newcommand*\\splitfrac[2]{\\genfrac{}{}{0pt}{1}{\\textstyle#1\\quad\\hfill}{\\textstyle\\hfill\\quad\\mathstrut#2}}",
    "\\newcommand*\\splitdfrac[2]{\\genfrac{}{}{0pt}{0}{#1\\quad\\hfill}{\\hfill\\quad\\mathstrut #2}}",
    "\\newcommand\\Aboxed[1]{\\@Aboxed#1&&\\ENDDNE}",
    "\\def\\@Aboxed#1&#2&#3\\ENDDNE{\\mathrlap{\\boxed{#1#2}}\\hphantom{\\displaystyle#1{}}\\kern\\fboxsep\\kern\\fboxrule"
        + "&\\hphantom{\\displaystyle{}#2}\\kern\\fboxsep\\kern\\fboxrule}",
    "\\newcommand\\MakeAboxedCommand[2]{\\newcommand#1[1]{\\@MakeAboxed{#2}##1&&\\ENDDNE}}",
    "\\def\\@MakeAboxed#1#2&#3&#4\\ENDDNE{\\mathrlap{#1{\\m@th$\\displaystyle#2#3$}}\\hphantom{\\displaystyle#2{}}\\MT@halfwidth{#1{}}"
        + "&\\hphantom{\\displaystyle{}#3}\\MT@halfwidth{#1{}}}",
    "\\newcommand\\MoveEqLeft[1][2]{\\kern #1em&\\kern -#1em}",
    "\\newdimen\\MT@aboveintertextsep\\newdimen\\MT@belowintertextsep \\newdimen\\MT@aboveshortintertextsep \\newdimen\\MT@belowshortintertextsep",
    "\\define@key{mathtools}{aboveintertextdim}{\\setlength\\MT@aboveintertextsep{#1}}\\define@key{mathtools}{belowintertextdim}{\\setlength\\MT@belowintertextsep{#1}}",
    "\\define@key{mathtools}{above-intertext-dim}{\\setlength\\MT@aboveintertextsep{#1}}"
        + "\\define@key{mathtools}{below-intertext-dim}{\\setlength\\MT@belowintertextsep{#1}}",
    "\\define@key{mathtools}{above-intertext-sep}{\\setlength\\MT@aboveintertextsep{#1}}"
        + "\\define@key{mathtools}{below-intertext-sep}{\\setlength\\MT@belowintertextsep{#1}}",
    "\\define@key{mathtools}{aboveshortintertextdim}{\\setlength\\MT@aboveshortintertextsep{#1}}"
        + "\\define@key{mathtools}{belowshortintertextdim}{\\setlength\\MT@belowshortintertextsep{#1}}",
    "\\define@key{mathtools}{above-short-intertext-dim}{\\setlength\\MT@aboveshortintertextsep{#1}}"
        + "\\define@key{mathtools}{below-short-intertext-dim}{\\setlength\\MT@belowshortintertextsep{#1}}",
    "\\define@key{mathtools}{above-short-intertext-sep}{\\setlength\\MT@aboveshortintertextsep{#1}}"
        + "\\define@key{mathtools}{below-short-intertext-sep}{\\setlength\\MT@belowshortintertextsep{#1}}",
    "\\define@key{mathtools}{above-shortintertext-sep}{\\setlength\\MT@aboveshortintertextsep{#1}}"
        + "\\define@key{mathtools}{below-shortintertext-sep}{\\setlength\\MT@belowshortintertextsep{#1}}",
    "\\setkeys{mathtools}{aboveshortintertextdim=3pt,belowshortintertextdim=3pt}",
    "\\newif\\ifMT@originalintertext \\newif\\ifMT@originalshortintertext",
    "\\define@key{mathtools}{original-intertext}[true]{\\@nameuse{MT@originalintertext#1}}",
    "\\define@key{mathtools}{original-shortintertext}[true]{\\@nameuse{MT@originalshortintertext#1}}",
    "\\newcommand\\SwapAboveDisplaySkip{\\noalign{\\vskip-\\abovedisplayskip\\vskip\\abovedisplayshortskip}}",
    "\\newdimen\\MT@multwidth",
    "\\define@key{mathtools}{firstline-afterskip}{\\def\\MT@multleft{#1}}\\define@key{mathtools}{lastline-preskip}{\\def\\MT@multright{#1}}",
    "\\define@key{mathtools}{multlined-width}{\\setlength\\MT@multwidth{#1}}\\define@key{mathtools}{multlined-pos}{\\def\\MT@multpos{#1}}",
    "\\setkeys{mathtools}{firstline-afterskip=\\multlinegap,lastline-preskip=\\multlinegap,multlined-width=0pt,multlined-pos=c,}",
    "\\newcommand\\MultlinedHook{}",
    "\\newenvironment{multlined}{\\MultlinedHook\\MT@multlined}{\\endMT@multlined}",
    "\\newcommand*\\newgathered[4]{\\newenvironment{#1}{\\def\\MT@gatheredpre{#2}\\def\\MT@gatheredpost{#3}\\def\\MT@gatheredend{#4}\\MT@gathered}"
        + "{\\endMT@gathered\\MT@gatheredend}}",
    "\\newcommand*\\renewgathered[4]{\\renewenvironment{#1}{\\def\\MT@gatheredpre{#2}\\def\\MT@gatheredpost{#3}\\def\\MT@gatheredend{#4}\\MT@gathered}"
        + "{\\endMT@gathered\\MT@gatheredend}}",
    "\\newgathered{lgathered}{}{\\hfil}{}\\newgathered{rgathered}{\\hfil}{}{}\\renewgathered{gathered}{\\hfil}{\\hfil}{}",
    "\\newcommand*\\refeq[1]{\\ifMT@showonlyrefs\\MT@newlabel{#1}\\fi\\textup{\\ref{#1}}}",
    "\\newcommand\\noeqref[1]{\\MT@noeqrefs#1,\\relax,}\\long\\def\\MT@noeqrefs#1,{\\ifx\\relax#1\\@empty\\else\\MT@noeqref{#1}\\expandafter\\MT@noeqrefs\\fi}",
    "\\define@key{mathtools}{showonlyrefs}[true]{\\@nameuse{MT@showonlyrefs#1}}",
    "\\define@key{mathtools}{showmanualtags}[true]{\\@ifundefined{MT@showmanualtags#1}{\\MT@truefalseerror\\MT@showmanualtagsfalse}"
        + "{\\@nameuse{MT@showmanualtags#1}}}",
    "\\def\\MT@definetagform#1[#2]#3#4{\\@namedef{MT@tagform@#1}##1{\\maketag@@@{#3\\ignorespaces{#2{##1}}\\unskip\\@@italiccorr#4}}}",
    "\\providecommand*\\newtagform[1]{\\@ifundefined{MT@tagform@#1}{\\@ifnextchar[{\\MT@definetagform#1}{\\MT@definetagform#1[]}}"
        + "{\\PackageError{mathtools}{The tag form `#1' is already defined\\MessageBreak You probably want to look up \\@backslashchar renewtagform instead}"
        + "{I will just ignore your wish for now.}}}",
    "\\providecommand*\\renewtagform[1]{\\@ifundefined{MT@tagform@#1}{\\PackageError{mathtools}{The tag form `#1' is not defined\\MessageBreak "
        + "You probably want to look up \\@backslashchar newtagform instead}{I will just ignore your wish for now.}}"
        + "{\\@ifnextchar[{\\MT@definetagform#1}{\\MT@definetagform#1[]}}}",
    "\\providecommand*\\usetagform[1]{\\@ifundefined{MT@tagform@#1}{\\PackageError{mathtools}{You have chosen the tag form `#1'\\MessageBreak "
        + "but it appears to be undefined}{I will use the default tag form instead.}\\@namedef{tagform@}{\\@nameuse{MT@tagform@default}}}"
        + "{\\@namedef{tagform@}{\\@nameuse{MT@tagform@#1}}}}",
    "\\newtagform{default}{(}{)}",
    "\\DeclareRobustCommand{\\prescript}[3]{\\mathop{}\\MT@prescript{\\MT@prescriptsup{#1}}{\\MT@prescriptsub{#2}}{\\vphantom{\\MT@prescriptarg{#3}}}"
        + "\\MT@prescriptarg{#3}}",
    "\\define@key{mathtools}{prescript-sup-format}{\\def\\MT@prescriptsup{#1}}\\define@key{mathtools}{prescript-sub-format}{\\def\\MT@prescriptsub{#1}}",
    "\\define@key{mathtools}{prescript-arg-format}{\\def\\MT@prescriptarg{#1}}",
    "\\newif\\ifMT@mathic",
    "\\def\\MT@mathic@true{\\ifMT@mathic\\else\\MT@mathictrue\\let\\MT@begininlinemath\\(\\DeclareRobustCommand*\\({\\relax\\ifmmode\\@badmath\\else"
        + "\\ifhmode\\ifdim\\fontdimen\\@ne\\font>\\z@\\ifdim\\lastskip>\\z@\\skip@\\lastskip\\unskip\\ifnum\\lastpenalty>\\z@\\count@\\lastpenalty\\unpenalty"
        + "\\else\\count@\\z@\\fi\\@@italiccorr\\ifnum\\count@>\\z@\\penalty\\count@\\fi\\hskip\\skip@\\else\\@@italiccorr\\fi\\fi\\fi$\\fi}\\fi}",
    "\\def\\MT@mathic@false{\\ifMT@mathic\\MT@mathicfalse\\let\\(\\MT@begininlinemath\\fi}",
    "\\define@key{mathtools}{mathic}[true]{\\@ifundefined{MT@mathic@#1}{\\MT@truefalseerror\\@nameuse{MT@mathic@false}}{\\@nameuse{MT@mathic@#1}}}",
    "\\setkeys{mathtools}{prescript-sup-format={},prescript-sub-format={},prescript-arg-format={},}",
    "\\providecommand*\\cramped[1][\\@empty]{\\relax\\ifx\\@empty#1\\@empty\\expandafter\\mathpalette\\expandafter\\MT@cramped\\else"
        + "\\expandafter\\MT@cramped\\expandafter#1\\fi}",
    "\\providecommand*\\crampedllap[1][\\@empty]{\\relax\\ifx\\@empty#1\\@empty\\expandafter\\mathpalette\\expandafter\\MT@crampedllap\\else"
        + "\\expandafter\\MT@crampedllap\\expandafter#1\\fi}\\def\\MT@crampedllap#1#2{{}\\llap{\\MT@cramped#1{#2}}}",
    "\\providecommand*\\crampedclap[1][\\@empty]{\\relax\\ifx\\@empty#1\\@empty\\expandafter\\mathpalette\\expandafter\\MT@crampedclap\\else"
        + "\\expandafter\\MT@crampedclap\\expandafter#1\\fi}\\def\\MT@crampedclap#1#2{{}\\clap{\\MT@cramped#1{#2}}}",
    "\\providecommand*\\crampedrlap[1][\\@empty]{\\relax\\ifx\\@empty#1\\@empty\\expandafter\\mathpalette\\expandafter\\MT@crampedrlap\\else"
        + "\\expandafter\\MT@crampedrlap\\expandafter#1\\fi}\\def\\MT@crampedrlap#1#2{{}\\rlap{\\MT@cramped#1{#2}}}",
    "\\newcommand{\\crampedsubstack}[1]{\\crampedsubarray{c}#1\\endcrampedsubarray}",
    "\\providecommand*\\mathmbox{\\mathpalette\\MT@mathmbox}\\def\\MT@mathmbox#1#2{\\mbox{$\\m@th#1#2$}}",
    "\\newenvironment{spreadlines}[1]{\\setlength{\\jot}{#1}\\ignorespaces}{\\ignorespacesafterend}",
    "\\newlength\\origjot \\setlength\\origjot{\\jot}\\newdimen\\MT@svwiabove \\newdimen\\MT@svwibelow",
    "\\define@key{mathtools}{shortvdotsadjustabove}{\\setlength\\MT@svwiabove{#1}}\\define@key{mathtools}{shortvdotsadjustbelow}{\\setlength\\MT@svwibelow{#1}}",
    "\\setkeys{mathtools}{shortvdotsadjustabove=2.15\\origjot,shortvdotsadjustbelow=\\origjot}",
    "\\newcommand\\MTFlushSpaceAbove{\\MT@untag\\\\\\MT@vskip{\\dimexpr-\\lineskip-\\MT@svwiabove-\\origjot\\relax}\\MT@untag}",
    "\\newcommand\\MTFlushSpaceBelow{\\\\\\MT@vskip{\\dimexpr-\\lineskip-\\MT@svwibelow-\\origjot\\relax}}",
    "\\def\\shortvdotswithin{\\relax\\@ifstar{\\MT@svwi{00}}{\\MT@svwi{01}}}",
    "\\def\\MT@svwi#1#2{\\MTFlushSpaceAbove\\if#1\\vdotswithin{#2}&\\else&\\vdotswithin{#2}\\fi\\MTFlushSpaceBelow}",
    "\\def\\ArrowBetweenLines{\\relax\\@ifstar{\\MT@abl{00}}{\\MT@abl{01}}}",
    "\\def\\MT@abl#1{\\@ifnextchar[{\\MT@abl@{#1}}{\\MT@abl@{#1}[\\Updownarrow]}}",
    "\\def\\MT@abl@#1[#2]{\\MT@untag\\\\\\MT@vskip{\\dimexpr-\\lineskip-\\jot\\relax}\\MT@untag\\if#1&&\\quad#2\\else#2\\quad\\fi\\\\\\MT@vskip{\\dimexpr-\\lineskip-\\jot\\relax}}",
    "\\def\\MT@cstostr{\\expandafter\\@gobble\\string}",
    "\\def\\MT@ifblank#1{\\expandafter\\ifx\\expandafter\\relax\\detokenize\\expandafter{\\@gobble#1?}\\relax\\expandafter\\@firstoftwo\\else"
        + "\\expandafter\\@secondoftwo\\fi}",
    "\\def\\MT@ifdefempty#1{\\expandafter\\expandafter\\expandafter\\MT@ifblank\\expandafter\\expandafter\\expandafter{\\expandafter\\strip@prefix\\meaning#1}}",
    "\\def\\MT@delimwrappers#1{\\@namedef{MT@delim@\\MT@cstostr#1@star@wrapper}##1##2##3{\\mathopen{}\\mathclose\\bgroup##1##2\\aftergroup\\egroup##3}"
        + "\\@namedef{MT@delim@\\MT@cstostr#1@nostarscaled@wrapper}##1##2##3{\\mathopen{##1}##2\\mathclose{##3}}"
        + "\\@namedef{MT@delim@\\MT@cstostr#1@nostarnonscaled@wrapper}##1##2##3{\\ifx.##1\\else\\mathopen##1\\fi##2\\ifx.##3\\else\\mathclose##3\\fi}}",
    "\\newcommand\\reDeclarePairedDelimiterInnerWrapper[3]{\\@ifundefined{MT@delim@\\MT@cstostr#1@#2@wrapper}{\\@latexerror{Wrapper not found for \\string#1 "
        + "and option '#2'.\\MessageBreak Either \\string#1 is not defined, or you are using the \\MessageBreak 'nostar' option, which is no longer supported. "
        + "\\MessageBreak Please use 'nostarnonscaled' or 'nostarscaled \\MessageBreak instead. }}{\\@namedef{MT@delim@\\MT@cstostr#1@#2@wrapper}##1##2##3{#3}}}",
    "\\newcommand*\\DeclarePairedDelimiter[3]{\\@ifdefinable{#1}{\\MT@delimwrappers{#1}"
        + "\\@namedef{MT@delim@\\MT@cstostr#1@star:}##1{\\@nameuse{MT@delim@\\MT@cstostr#1@star@wrapper}{\\left#2}{##1}{\\right#3}}"
        + "\\expandafter\\expandafter\\expandafter\\newcommand\\expandafter\\csname MT@delim@\\MT@cstostr#1@nostar:\\endcsname[2][\\\\@gobble]{"
        + "\\def\\@tempa{\\\\@gobble}\\def\\@tempb{##1}\\ifx\\@tempa\\@tempb\\@nameuse{MT@delim@\\MT@cstostr#1@nostarnonscaled@wrapper}{#2}{##2}{#3}"
        + "\\else\\MT@ifblank{##1}{\\@nameuse{MT@delim@\\MT@cstostr#1@nostarnonscaled@wrapper}{#2}{##2}{#3}}"
        + "{\\@nameuse{MT@delim@\\MT@cstostr#1@nostarscaled@wrapper}{\\@nameuse{\\MT@cstostr##1l}#2}{##2}{\\@nameuse{\\MT@cstostr##1r}#3}}\\fi}"
        + "\\DeclareRobustCommand{#1}{\\@ifstar{\\@nameuse{MT@delim@\\MT@cstostr#1@star:}}{\\@nameuse{MT@delim@\\MT@cstostr#1@nostar:}}}}}",
    "\\def\\@MHempty{}",
    "\\def\\MT@delimxtest#1{\\ifnum#1>9\\relax\\@latexerror{No more than 9 arguments}\\else\\ifnum#1<1\\relax"
        + "\\@latexerror{Macro need 1 or more arguments.\\MessageBreak Please change [#1] to [1] ...[9]}\\fi\\fi}",
    "\\def\\MT@delimgenerator#1#2#3#4#5#6#7{\\expandafter\\expandafter\\expandafter\\newcommand\\expandafter\\csname MT@delim@\\MT@cstostr#1@nostar@inner:\\endcsname"
        + "[#2]{#3\\def\\@tempa{\\@MHempty}\\expandafter\\def\\expandafter\\@tempb\\expandafter{\\delimsize}\\ifx\\@tempa\\@tempb"
        + "\\@nameuse{MT@delim@\\MT@cstostr#1@nostarnonscaled@wrapper}{#4}{#7}{#5}\\else\\MT@ifdefempty{\\delimsize}"
        + "{\\@nameuse{MT@delim@\\MT@cstostr#1@nostarnonscaled@wrapper}{#4}{#7}{#5}}{\\@nameuse{MT@delim@\\MT@cstostr#1@nostarscaled@wrapper}"
        + "{\\expandafter\\expandafter\\expandafter\\csname\\expandafter\\MT@cstostr\\delimsize l\\endcsname#4}{#7}"
        + "{\\expandafter\\expandafter\\expandafter\\csname\\expandafter\\MT@cstostr\\delimsize r\\endcsname#5}}\\fi#6\\endgroup}}",
    "\\def\\DeclarePairedDelimiterXPP#1[#2]#3#4#5#6#7{\\@ifdefinable{#1}{\\MT@delimxtest{#2}\\MT@delimwrappers{#1}"
        + "\\expandafter\\expandafter\\expandafter\\newcommand\\expandafter\\csname MT@delim@\\MT@cstostr#1@star:\\endcsname[#2]{\\begingroup"
        + "\\def\\delimsize{\\middle}#3\\@nameuse{MT@delim@\\MT@cstostr#1@star@wrapper}{\\left#4}{#7}{\\right#5}#6\\endgroup}"
        + "\\expandafter\\expandafter\\expandafter\\newcommand\\expandafter\\csname MT@delim@\\MT@cstostr#1@nostar:\\endcsname[1][\\@MHempty]{\\begingroup"
        + "\\def\\delimsize{##1}\\@nameuse{MT@delim@\\MT@cstostr#1@nostar@inner:}}\\MT@delimgenerator{#1}{#2}{#3}{#4}{#5}{#6}{#7}"
        + "\\DeclareRobustCommand{#1}{\\@ifstar{\\@nameuse{MT@delim@\\MT@cstostr#1@star:}}{\\@nameuse{MT@delim@\\MT@cstostr#1@nostar:}}}}}",
    "\\def\\DeclarePairedDelimiterX#1[#2]#3#4#5{\\DeclarePairedDelimiterXPP{#1}[#2]{}{#3}{#4}{}{#5}}",
    "\\catcode`\\@=12"
];

const ACTIVE_FRACTIONS: ReadonlyArray<readonly [number, number, number]> = [[0x2189, 0, 3], [0x2152, 1, 10], [0x2151, 1, 9], [0x215B, 1, 8],
    [0x2150, 1, 7], [0x2159, 1, 6], [0x2155, 1, 5], [0xBC, 1, 4], [0x2153, 1, 3], [0x215C, 3, 8], [0x2156, 2, 5], [0xBD, 1, 2], [0x2157, 3, 5], [0x215D, 5, 8],
    [0x2154, 2, 3], [0xBE, 3, 4], [0x2158, 4, 5], [0x215A, 5, 6], [0x215E, 7, 8]];
const SUPERSCRIPTS: ReadonlyMap<number, string> = new Map<number, string>([[0x2070, "0"], [0xB9, "1"], [0xB2, "2"], [0xB3, "3"], [0x2074, "4"],
    [0x2075, "5"], [0x2076, "6"], [0x2077, "7"], [0x2078, "8"], [0x2079, "9"], [0x207A, "+"], [0x207B, "-"], [0x207C, "="], [0x207D, "("], [0x207E, ")"],
    [0x1D2C, "A"], [0x1D2E, "B"], [0x1D30, "D"], [0x1D31, "E"], [0x1D33, "G"], [0x1D34, "H"], [0x1D35, "I"], [0x1D36, "J"], [0x1D37, "K"], [0x1D38, "L"],
    [0x1D39, "M"], [0x1D3A, "N"], [0x1D3C, "O"], [0x1D3E, "P"], [0x1D3F, "R"], [0x1D40, "T"], [0x1D41, "U"], [0x2C7D, "V"], [0x1D42, "W"], [0x1D43, "a"],
    [0x1D47, "b"], [0x1D9C, "c"], [0x1D48, "d"], [0x1D49, "e"], [0x1DA0, "f"], [0x1D4D, "g"], [0x2B0, "h"], [0x2071, "i"], [0x2B2, "j"], [0x1D4F, "k"],
    [0x2E1, "l"], [0x1D50, "m"], [0x207F, "n"], [0x1D52, "o"], [0x1D56, "p"], [0x2B3, "r"], [0x2E2, "s"], [0x1D57, "t"], [0x1D58, "u"], [0x1D5B, "v"],
    [0x2B7, "w"], [0x2E3, "x"], [0x2B8, "y"], [0x1DBB, "z"], [0x1D5D, "\\beta"], [0x1D5E, "\\gamma"], [0x1D5F, "\\delta"], [0x1D60, "\\phi"],
    [0x1D61, "\\chi"], [0x1DBF, "\\theta"]]);
const SUBSCRIPTS: ReadonlyMap<number, string> = new Map<number, string>([[0x2080, "0"], [0x2081, "1"], [0x2082, "2"], [0x2083, "3"], [0x2084, "4"],
    [0x2085, "5"], [0x2086, "6"], [0x2087, "7"], [0x2088, "8"], [0x2089, "9"], [0x208A, "+"], [0x208B, "-"], [0x208C, "="], [0x208D, "("], [0x208E, ")"],
    [0x2090, "a"], [0x2091, "e"], [0x2095, "h"], [0x1D62, "i"], [0x2C7C, "j"], [0x2096, "k"], [0x2097, "l"], [0x2098, "m"], [0x2099, "n"], [0x2092, "o"],
    [0x209A, "p"], [0x1D63, "r"], [0x209B, "s"], [0x209C, "t"], [0x1D64, "u"], [0x1D65, "v"], [0x2093, "x"], [0x1D66, "\\beta"], [0x1D67, "\\gamma"],
    [0x1D68, "\\rho"], [0x1D69, "\\phi"], [0x1D6A, "\\chi"]]);
const PRIMES: ReadonlyMap<number, number> = new Map<number, number>([[0x27, 1], [0x2032, 1], [0x2033, 2], [0x2034, 3], [0x2057, 4]]);
const BACKPRIMES: ReadonlyMap<number, number> = new Map<number, number>([[0x60, 1], [0x2035, 1], [0x2036, 2], [0x2037, 3]]);

export class TexPrelude {

    static scripts(superscript: boolean): ReadonlyMap<number, string> {
        return superscript ? SUPERSCRIPTS : SUBSCRIPTS;
    }

    static primes(back: boolean): ReadonlyMap<number, number> {
        return back ? BACKPRIMES : PRIMES;
    }

    source(): string {
        return KERNEL.join("\n") + "\n" + MATH.join("\n") + "\n" + this.mathActives();
    }

    private mathActives(): string {
        // um-code-epilogue.dtx: a vulgar fraction is \frac, or \tfrac with smallfrac, and \int_step_inline:nnnn from 0 to 26 maps
        // the full-width letters, and the two brackets after them, to ASCII; \@@_mathactive_remap:nn makes each one math-active.
        const remaps: Array<readonly [number, string]> = [];
        for (const [code, numerator, denominator] of ACTIVE_FRACTIONS) {
            remaps.push([code, "\\um@frac{" + numerator + "}{" + denominator + "}"]);
        }
        for (let step: number = 0; step <= 9; step++) {
            remaps.push([0xFF10 + step, "\\char" + (0x30 + step) + " "]);
        }
        for (let step: number = 0; step <= 26; step++) {
            remaps.push([0xFF21 + step, "\\char" + (0x41 + step) + " "], [0xFF41 + step, "\\char" + (0x61 + step) + " "]);
        }
        // um-code-sscript.dtx: a superscript or subscript character starts the chain that \um@sscript reads on.
        for (const [code, replacement] of SUPERSCRIPTS) {
            remaps.push([code, "\\um@sscript^{" + replacement + "}"]);
        }
        for (const [code, replacement] of SUBSCRIPTS) {
            remaps.push([code, "\\um@sscript_{" + replacement + "}"]);
        }
        let source: string = "\\catcode`\\@=11\n";
        for (const [code, meaning] of remaps) {
            const hex: string = "\"" + code.toString(16).toUpperCase();
            source += "\\begingroup\\catcode" + hex + "=13 \\protected\\gdef" + String.fromCodePoint(code) + "{" + meaning + "}\\endgroup\\mathcode" + hex
                + "=\"8000\n";
        }
        // um-code-primes.dtx, \@@_define_prime_chars: at the start of the document every prime character starts a chain of primes;
        // \um@primechars holds those definitions until then.
        let catcodes: string = "";
        let definitions: string = "";
        for (const [kind, table] of [["p", PRIMES], ["b", BACKPRIMES]] as const) {
            for (const [code, weight] of table) {
                const hex: string = "\"" + code.toString(16).toUpperCase();
                catcodes += "\\catcode" + hex + "=13 ";
                definitions += "\\protected\\gdef" + String.fromCodePoint(code) + "{\\um@prime{" + kind + "}{" + weight + "}}\\global\\mathcode" + hex + "=\"8000 ";
            }
        }
        source += "\\begingroup" + catcodes + "\\gdef\\um@primechars{" + definitions + "}\\endgroup\n";
        return source + "\\catcode`\\@=12\n";
    }
}
