import 'package:flutter/cupertino.dart' show CupertinoPageTransitionsBuilder;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';
import 'tokens.dart';

/// Material theme built from the tokens, so stock widgets (dialogs, inputs,
/// snack bars) already look like ours.
ThemeData tamaleTheme() {
  final base = ThemeData(useMaterial3: true, brightness: Brightness.light);
  final text = GoogleFonts.interTextTheme(base.textTheme).apply(bodyColor: Td.ink, displayColor: Td.ink);
  OutlineInputBorder border(Color c, [double w = 1.5]) =>
      OutlineInputBorder(borderRadius: BorderRadius.circular(Td.r16), borderSide: BorderSide(color: c, width: w));
  return base.copyWith(
    scaffoldBackgroundColor: Td.paper,
    colorScheme: const ColorScheme.light(
      primary: Td.ink, onPrimary: Td.paper, secondary: Td.saffron, onSecondary: Td.ink,
      tertiary: Td.indigo, error: Td.laterite, surface: Td.paper, onSurface: Td.ink,
    ),
    textTheme: text,
    splashFactory: NoSplash.splashFactory, // pressed states are handled by Pressable
    highlightColor: Colors.transparent,
    appBarTheme: AppBarTheme(
      backgroundColor: Td.paper, foregroundColor: Td.ink, elevation: 0, scrolledUnderElevation: 0, centerTitle: false,
      titleTextStyle: TdType.ui(17, weight: FontWeight.w600),
      systemOverlayStyle: SystemUiOverlayStyle.dark.copyWith(statusBarColor: Colors.transparent),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true, fillColor: Td.card, isDense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      hintStyle: TdType.ui(16, color: Td.ink3),
      border: border(Td.line), enabledBorder: border(Td.line), focusedBorder: border(Td.ink, 2),
      errorBorder: border(Td.laterite), focusedErrorBorder: border(Td.laterite, 2),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating, backgroundColor: Td.ink, contentTextStyle: TdType.ui(14, color: Td.paper, weight: FontWeight.w500),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Td.r16)),
    ),
    bottomSheetTheme: const BottomSheetThemeData(
      backgroundColor: Td.paper, showDragHandle: true, dragHandleColor: Td.line,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(Td.r28))),
    ),
    dialogTheme: DialogThemeData(backgroundColor: Td.paper, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Td.r28))),
    pageTransitionsTheme: const PageTransitionsTheme(builders: {
      TargetPlatform.android: CupertinoPageTransitionsBuilder(), // the web app's slide-in, not Android's fade-zoom
      TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
    }),
  );
}
