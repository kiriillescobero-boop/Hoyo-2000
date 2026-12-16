// ===================== HOYO 2000 — la carrera usa la progresión v2 =====================
// generateHole(n) da el hoyo n de la carrera nueva. Con más argumentos (generateHole(n, variante)) sigue siendo el
// generador antiguo, igual que antes. El reto diario (generateDaily), el editor y los hoyos de la comunidad no cambian.
;(function () { const v1 = generateHole; generateHole = function (n) { return arguments.length > 1 ? v1.apply(null, arguments) : PROG.generateHoleV2(n); }; })();
