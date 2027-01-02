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

// Each entry is "name:code points", where any of the code points has the meaning of the symbol.
export class AmsSymbols {
    static table(entries) {
        const result = new Map();
        for (const entry of entries.trim().split(/\s+/)) {
            const [name, codes] = entry.split(":");
            result.set(name, codes.split(",").map((code) => String.fromCodePoint(parseInt(code, 16))));
        }
        return result;
    }

    // Variant glyphs may be followed by the variation selector that asks for them.
    static accepts(accepted, text) {
        return accepted.includes(text.replace("\ufe00", ""));
    }

    static first() {
        return AmsSymbols.table(`
boxdot:22a1 boxplus:229e boxtimes:22a0 square:25a1,25fb blacksquare:25a0,25fc centerdot:22c5,2b1d,25aa,b7
lozenge:25ca,2662,25c7 blacklozenge:29eb,2666,25c6 circlearrowright:21bb circlearrowleft:21ba
rightleftharpoons:21cc leftrightharpoons:21cb boxminus:229f Vdash:22a9 Vvdash:22aa vDash:22a8
twoheadrightarrow:21a0 twoheadleftarrow:219e leftleftarrows:21c7 rightrightarrows:21c9 upuparrows:21c8
downdownarrows:21ca upharpoonright:21be restriction:21be downharpoonright:21c2 upharpoonleft:21bf
downharpoonleft:21c3 rightarrowtail:21a3 leftarrowtail:21a2 leftrightarrows:21c6 rightleftarrows:21c4 Lsh:21b0
Rsh:21b1 rightsquigarrow:21dd,2933 leftrightsquigarrow:21ad looparrowleft:21ab looparrowright:21ac circeq:2257
succsim:227f gtrsim:2273 gtrapprox:2a86 multimap:22b8 therefore:2234 because:2235 doteqdot:2251 Doteq:2251
triangleq:225c precsim:227e lesssim:2272 lessapprox:2a85 eqslantless:2a95 eqslantgtr:2a96 curlyeqprec:22de
curlyeqsucc:22df preccurlyeq:227c leqq:2266 leqslant:2a7d lessgtr:2276 backprime:2035 risingdotseq:2253
fallingdotseq:2252 succcurlyeq:227d geqq:2267 geqslant:2a7e gtrless:2277 sqsubset:228f sqsupset:2290
vartriangleright:22b3 vartriangleleft:22b2 trianglerighteq:22b5 trianglelefteq:22b4 bigstar:2605 between:226c
blacktriangledown:25be,25bc blacktriangleright:25b8,25b6 blacktriangleleft:25c2,25c0 vartriangle:25b3,25b5
blacktriangle:25b4,25b2 triangledown:25bf,25bd eqcirc:2256 lesseqgtr:22da gtreqless:22db lesseqqgtr:2a8b
gtreqqless:2a8c Rrightarrow:21db Lleftarrow:21da veebar:22bb barwedge:22bc,2305 doublebarwedge:2a5e,2306
angle:2220 measuredangle:2221 sphericalangle:2222 varpropto:221d smallsmile:2323 smallfrown:2322 Subset:22d0
Supset:22d1 Cup:22d3 doublecup:22d3 Cap:22d2 doublecap:22d2 curlywedge:22cf curlyvee:22ce leftthreetimes:22cb
rightthreetimes:22cc subseteqq:2ac5 supseteqq:2ac6 bumpeq:224f Bumpeq:224e lll:22d8 llless:22d8 ggg:22d9
gggtr:22d9 circledS:24c8 pitchfork:22d4 dotplus:2214 backsim:223d backsimeq:22cd complement:2201
intercal:22ba circledcirc:229a circledast:229b circleddash:229d ulcorner:231c urcorner:231d llcorner:231e
lrcorner:231f
`);
    }

    static second() {
        return AmsSymbols.table(`
lvertneqq:2268 gvertneqq:2269 nleq:2270 ngeq:2271 nless:226e ngtr:226f nprec:2280 nsucc:2281 lneqq:2268
gneqq:2269 nleqslant:2a7d,2270 ngeqslant:2a7e,2271 lneq:2a87 gneq:2a88 npreceq:22e0,2aaf nsucceq:22e1,2ab0
precnsim:22e8 succnsim:22e9 lnsim:22e6 gnsim:22e7 nleqq:2266,2270 ngeqq:2267,2271 precneqq:2ab5 succneqq:2ab6
precnapprox:2ab9 succnapprox:2aba lnapprox:2a89 gnapprox:2a8a nsim:2241 ncong:2247 diagup:2571 diagdown:2572
varsubsetneq:228a varsupsetneq:228b nsubseteqq:2ac5,2288 nsupseteqq:2ac6,2289 subsetneqq:2acb
supsetneqq:2acc varsubsetneqq:2acb varsupsetneqq:2acc subsetneq:228a supsetneq:228b nsubseteq:2288
nsupseteq:2289 nparallel:2226 nmid:2224 nshortmid:2224 nshortparallel:2226 nvdash:22ac nVdash:22ae
nvDash:22ad nVDash:22af ntrianglerighteq:22ed ntrianglelefteq:22ec ntriangleleft:22ea ntriangleright:22eb
nleftarrow:219a nrightarrow:219b nLeftarrow:21cd nRightarrow:21cf nLeftrightarrow:21ce nleftrightarrow:21ae
divideontimes:22c7 varnothing:2205,29b0 nexists:2204 Finv:2132 Game:2141 mho:2127 eth:f0 eqsim:2242 beth:2136
gimel:2137 daleth:2138 lessdot:22d6 gtrdot:22d7 ltimes:22c9 rtimes:22ca shortmid:2223 shortparallel:2225
smallsetminus:2216 thicksim:223c thickapprox:2248 approxeq:224a precapprox:2ab7 succapprox:2ab8
curvearrowleft:21b6 curvearrowright:21b7 digamma:3dd varkappa:3f0 Bbbk:6b,1d55c hslash:210f hbar:210f,127
backepsilon:3f6
`);
    }
}
