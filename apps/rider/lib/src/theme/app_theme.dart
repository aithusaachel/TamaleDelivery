import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

class AppColors {
  static const surfaceLight = Color(0xFFFBF7EE);
  static const surfaceDark = Color(0xFF131210);

  static const inkLight = Color(0xFF111111);
  static const inkDark = Color(0xFFF4EEE0);

  static const ink2Light = Color(0xFF5B534A);
  static const ink2Dark = Color(0xFF9A8F7D);

  static const hairlineLight = Color(0xFFE6DFC9);
  static const hairlineDark = Color(0xFF26231E);

  static const actionLight = Color(0xFFB0411C);
  static const actionDark = Color(0xFFE07A54);

  static const goLight = Color(0xFF2E6B36);
  static const goDark = Color(0xFF6FA876);

  static const dangerLight = Color(0xFFA1261C);
  static const dangerDark = Color(0xFFE57461);

  // Cash tape does not flip with dark mode — cash is cash in either
  // appearance, and the tape reads as a physical object (printed receipt).
  static const cashSurface = Color(0xFF2A241C);
  static const cashInk = Color(0xFFF4EEE0);
  static const cashAmber = Color(0xFFD89C45);
  static const cashHairline = Color(0xFF3F3728);
}

class AppMono {
  static const List<FontFeature> _features = [
    FontFeature.tabularFigures(),
    FontFeature.slashedZero(),
  ];

  static TextStyle xl({Color? color}) => GoogleFonts.ibmPlexMono(
        fontSize: 48,
        fontWeight: FontWeight.w700,
        height: 1.0,
        letterSpacing: -1.0,
        color: color,
        fontFeatures: _features,
      );

  static TextStyle large({Color? color}) => GoogleFonts.ibmPlexMono(
        fontSize: 28,
        fontWeight: FontWeight.w500,
        height: 1.1,
        letterSpacing: -0.3,
        color: color,
        fontFeatures: _features,
      );

  static TextStyle code({Color? color}) => GoogleFonts.ibmPlexMono(
        fontSize: 40,
        fontWeight: FontWeight.w700,
        height: 1.0,
        color: color,
        fontFeatures: _features,
      );

  static TextStyle small({Color? color}) => GoogleFonts.ibmPlexMono(
        fontSize: 15,
        fontWeight: FontWeight.w500,
        height: 1.2,
        color: color,
        fontFeatures: _features,
      );
}

class AppTheme {
  static ThemeData get light => _build(Brightness.light);
  static ThemeData get dark => _build(Brightness.dark);

  static ThemeData _build(Brightness brightness) {
    final isDark = brightness == Brightness.dark;

    final surface = isDark ? AppColors.surfaceDark : AppColors.surfaceLight;
    final ink = isDark ? AppColors.inkDark : AppColors.inkLight;
    final ink2 = isDark ? AppColors.ink2Dark : AppColors.ink2Light;
    final hairline = isDark ? AppColors.hairlineDark : AppColors.hairlineLight;
    final action = isDark ? AppColors.actionDark : AppColors.actionLight;
    final go = isDark ? AppColors.goDark : AppColors.goLight;
    final danger = isDark ? AppColors.dangerDark : AppColors.dangerLight;

    // No fontFamily specified — Flutter resolves to SF Pro on iOS and Roboto
    // on Android. HIG `typography.md` § Using system fonts.
    final textTheme = TextTheme(
      displayLarge: TextStyle(
        fontSize: 34,
        fontWeight: FontWeight.w700,
        color: ink,
        height: 1.1,
        letterSpacing: -0.6,
      ),
      headlineLarge: TextStyle(
        fontSize: 22,
        fontWeight: FontWeight.w600,
        color: ink,
        height: 1.25,
        letterSpacing: -0.3,
      ),
      titleLarge: TextStyle(
        fontSize: 17,
        fontWeight: FontWeight.w600,
        color: ink,
        height: 1.3,
      ),
      bodyLarge: TextStyle(
        fontSize: 17,
        fontWeight: FontWeight.w400,
        color: ink,
        height: 1.4,
      ),
      bodyMedium: TextStyle(
        fontSize: 15,
        fontWeight: FontWeight.w400,
        color: ink2,
        height: 1.4,
      ),
      labelLarge: TextStyle(
        fontSize: 17,
        fontWeight: FontWeight.w600,
        color: ink,
        height: 1.2,
      ),
      labelMedium: TextStyle(
        fontSize: 13,
        fontWeight: FontWeight.w600,
        color: ink2,
        height: 1.3,
      ),
      labelSmall: TextStyle(
        fontSize: 13,
        fontWeight: FontWeight.w600,
        color: ink2,
        height: 1.3,
      ),
    );

    final colorScheme = ColorScheme(
      brightness: brightness,
      primary: action,
      onPrimary: Colors.white,
      secondary: go,
      onSecondary: Colors.white,
      error: danger,
      onError: Colors.white,
      surface: surface,
      onSurface: ink,
      onSurfaceVariant: ink2,
      outline: hairline,
      surfaceContainerHighest: surface,
    );

    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      scaffoldBackgroundColor: surface,
      colorScheme: colorScheme,
      dividerColor: hairline,
      dividerTheme: DividerThemeData(color: hairline, thickness: 1, space: 1),
      textTheme: textTheme,
      appBarTheme: AppBarTheme(
        backgroundColor: surface,
        foregroundColor: ink,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: textTheme.titleLarge,
        iconTheme: IconThemeData(color: ink),
      ),
      bottomNavigationBarTheme: BottomNavigationBarThemeData(
        backgroundColor: surface,
        selectedItemColor: ink,
        unselectedItemColor: ink2,
        type: BottomNavigationBarType.fixed,
        elevation: 0,
        selectedLabelStyle:
            textTheme.labelSmall?.copyWith(color: ink, fontWeight: FontWeight.w700),
        unselectedLabelStyle: textTheme.labelSmall?.copyWith(fontWeight: FontWeight.w600),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: action,
          foregroundColor: Colors.white,
          minimumSize: const Size.fromHeight(56),
          elevation: 0,
          shadowColor: Colors.transparent,
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          textStyle: textTheme.labelLarge?.copyWith(color: Colors.white),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: ink,
          minimumSize: const Size.fromHeight(56),
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
          side: BorderSide(color: hairline, width: 1),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          textStyle: textTheme.labelLarge,
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: ink2,
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          minimumSize: const Size(44, 44),
          textStyle: textTheme.titleLarge,
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor: isDark ? AppColors.inkLight : AppColors.inkDark,
        contentTextStyle: TextStyle(
          color: isDark ? AppColors.inkDark : AppColors.inkLight,
          fontSize: 15,
          fontWeight: FontWeight.w500,
        ),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      ),
    );
  }

  // Deprecated aliases keep screens that haven't been rebuilt yet (offer,
  // active delivery, earnings, account) compiling. They remap old names to
  // the new palette so those screens inherit the new look automatically.
  // Delete each reference as its screen is rebuilt.

  @Deprecated('Use AppTheme.light')
  static ThemeData get lightTheme => light;
  @Deprecated('Use AppTheme.dark')
  static ThemeData get darkTheme => dark;

  @Deprecated('Use ColorScheme.primary / AppColors.actionLight')
  static const clearBlue = AppColors.actionLight;
  @Deprecated('Use ColorScheme.primary')
  static const clearBlueHover = AppColors.actionLight;
  @Deprecated('Use AppColors.hairlineLight')
  static const blueTint = AppColors.hairlineLight;
  @Deprecated('Use AppColors.surfaceLight')
  static const background = AppColors.surfaceLight;
  @Deprecated('Use AppColors.surfaceLight')
  static const warmIvory = AppColors.surfaceLight;
  @Deprecated('Use AppColors.surfaceLight')
  static const surface = AppColors.surfaceLight;
  @Deprecated('Use AppColors.surfaceLight')
  static const surfaceMuted = AppColors.surfaceLight;
  @Deprecated('Use Colors.white')
  static const white = Colors.white;
  @Deprecated('Use AppColors.inkLight')
  static const textPrimary = AppColors.inkLight;
  @Deprecated('Use AppColors.inkLight')
  static const primaryText = AppColors.inkLight;
  @Deprecated('Use AppColors.ink2Light')
  static const textSecondary = AppColors.ink2Light;
  @Deprecated('Use AppColors.ink2Light')
  static const secondaryText = AppColors.ink2Light;
  @Deprecated('Use AppColors.ink2Light')
  static const textMuted = AppColors.ink2Light;
  @Deprecated('Use AppColors.ink2Light')
  static const mutedText = AppColors.ink2Light;
  @Deprecated('Use AppColors.hairlineLight')
  static const border = AppColors.hairlineLight;
  @Deprecated('Use AppColors.hairlineLight')
  static const divider = AppColors.hairlineLight;
  @Deprecated('Use AppColors.goLight')
  static const success = AppColors.goLight;
  @Deprecated('Use AppColors.goLight')
  static const successBg = AppColors.goLight;
  @Deprecated('Use AppColors.goLight')
  static const successText = AppColors.goLight;
  @Deprecated('Use AppColors.cashAmber')
  static const warning = AppColors.cashAmber;
  @Deprecated('Use AppColors.cashAmber')
  static const warningBg = AppColors.cashAmber;
  @Deprecated('Use AppColors.cashAmber')
  static const warningText = AppColors.cashAmber;
  @Deprecated('Use AppColors.dangerLight')
  static const error = AppColors.dangerLight;
  @Deprecated('Use AppColors.dangerLight')
  static const errorBg = AppColors.dangerLight;
  @Deprecated('Use AppColors.dangerLight')
  static const errorText = AppColors.dangerLight;
  @Deprecated('Use AppColors.surfaceDark')
  static const midnightNavy = AppColors.surfaceDark;
  @Deprecated('Use AppColors.surfaceDark')
  static const deepNavy = AppColors.surfaceDark;
  @Deprecated('Use AppColors.surfaceDark')
  static const navySurface = AppColors.surfaceDark;
  @Deprecated('Use AppColors.surfaceDark')
  static const darkBackground = AppColors.surfaceDark;
  @Deprecated('Use AppColors.surfaceDark')
  static const darkSurface = AppColors.surfaceDark;
  @Deprecated('Use AppColors.surfaceDark')
  static const darkCard = AppColors.surfaceDark;
  @Deprecated('Use AppColors.hairlineDark')
  static const darkBorder = AppColors.hairlineDark;
  @Deprecated('Use AppColors.inkDark')
  static const darkText = AppColors.inkDark;
  @Deprecated('Use AppColors.ink2Dark')
  static const darkSubtext = AppColors.ink2Dark;
}
