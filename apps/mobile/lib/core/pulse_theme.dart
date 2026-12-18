import 'package:flutter/material.dart';

class PulseColors {
  static const background = Color(0xFF0E0E12);
  static const surface = Color(0xFF17181F);
  static const surfaceAlt = Color(0xFF1E1F28);
  static const track = Color(0xFF262733);
  static const border = Color(0x14FFFFFF);
  static const pink = Color(0xFFFF3D68);
  static const coral = Color(0xFFFF5E62);
  static const orange = Color(0xFFFF8C42);
  static const peach = Color(0xFFFFA36C);
  static const magenta = Color(0xFFF46B9C);
  static const textMuted = Color(0xFF8E92A4);

  static const primaryGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [pink, coral, orange],
  );
}

ThemeData buildPulseTheme() {
  final base = ThemeData.dark(useMaterial3: true);
  return base.copyWith(
    scaffoldBackgroundColor: PulseColors.background,
    colorScheme: const ColorScheme.dark(
      primary: PulseColors.pink,
      secondary: PulseColors.orange,
      surface: PulseColors.surface,
      onPrimary: Colors.white,
      onSurface: Colors.white,
    ),
    cardTheme: CardThemeData(
      color: PulseColors.surface,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: const BorderSide(color: PulseColors.border),
      ),
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: PulseColors.background,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
    ),
  );
}

BoxDecoration pulseCardDecoration({double radius = 22, Color? borderColor}) {
  return BoxDecoration(
    color: PulseColors.surface,
    borderRadius: BorderRadius.circular(radius),
    border: Border.all(color: borderColor ?? PulseColors.border),
  );
}
