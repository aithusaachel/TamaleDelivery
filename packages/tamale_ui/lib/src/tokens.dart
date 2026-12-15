import 'package:flutter/animation.dart';
import 'package:flutter/painting.dart';
import 'package:google_fonts/google_fonts.dart';

/// Colours: identical values to the web design tokens.
abstract final class Td {
  static const ink = Color(0xFF16110D);
  static const ink2 = Color(0xFF6E675F); // secondary text
  static const ink3 = Color(0xFF9C958C); // hints
  static const paper = Color(0xFFF7F6F3); // app background
  static const paper2 = Color(0xFFEFECE6);
  static const card = Color(0xFFFFFFFF);
  static const cream = Color(0xFFFFF6E4);
  static const line = Color(0xFFE7E3DC);

  static const saffron = Color(0xFFFFB21C); // brand
  static const saffronSoft = Color(0xFFFFF0CC);
  static const indigo = Color(0xFF3A35E0); // routes, drop-off, links
  static const indigoSoft = Color(0xFFE9E8FC);
  static const laterite = Color(0xFFDE4A28); // danger, "needs attention"
  static const lateriteSoft = Color(0xFFFCE6E0);
  static const leaf = Color(0xFF17955A); // online, success, cash in
  static const leafSoft = Color(0xFFDDF2E7);
  static const night = Color(0xFF0E0D0B); // rider on-shift surfaces

  /// Corner radii: only these four, like the web.
  static const r8 = 8.0, r16 = 16.0, r28 = 28.0, rPill = 999.0;

  /// Spacing scale.
  static const s4 = 4.0, s8 = 8.0, s12 = 12.0, s16 = 16.0, s20 = 20.0, s24 = 24.0, s32 = 32.0;
}

/// Motion: the web's easing curves and durations.
abstract final class TdMotion {
  static const ease = Cubic(0.22, 1, 0.36, 1); // most transitions
  static const spring = Cubic(0.34, 1.56, 0.64, 1); // small overshoot for pops
  static const fast = Duration(milliseconds: 180);
  static const base = Duration(milliseconds: 320);
  static const slow = Duration(milliseconds: 560);
}

/// Type: Fraunces for display and big numbers, Inter for interface text,
/// JetBrains Mono for codes and plates.
abstract final class TdType {
  static TextStyle display(double size, {Color color = Td.ink, FontWeight weight = FontWeight.w600}) =>
      GoogleFonts.fraunces(fontSize: size, height: 0.98, fontWeight: weight, color: color, letterSpacing: -size * 0.04);

  static TextStyle ui(double size, {Color color = Td.ink, FontWeight weight = FontWeight.w400, double height = 1.4}) =>
      GoogleFonts.inter(fontSize: size, height: height, fontWeight: weight, color: color, letterSpacing: -size * 0.011);

  static TextStyle mono(double size, {Color color = Td.ink, FontWeight weight = FontWeight.w600}) =>
      GoogleFonts.jetBrainsMono(fontSize: size, fontWeight: weight, color: color,
          fontFeatures: const [FontFeature.tabularFigures(), FontFeature.slashedZero()]);

  // named steps used across screens
  static TextStyle get h1 => display(34);
  static TextStyle get h2 => display(26);
  static TextStyle get h3 => display(20);
  static TextStyle get body => ui(15);
  static TextStyle get bodyStrong => ui(15, weight: FontWeight.w600);
  static TextStyle get small => ui(13, color: Td.ink2);
  static TextStyle get label => ui(12, color: Td.ink2, weight: FontWeight.w600);
}

/// Money: "GH₵ 21.00", always two decimals.
String cedi(num v) => 'GH₵ ${v.toStringAsFixed(2)}';
