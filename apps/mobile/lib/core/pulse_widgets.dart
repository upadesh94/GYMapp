import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'pulse_theme.dart';

class PulseLogoMark extends StatelessWidget {
  const PulseLogoMark({super.key, this.fontSize = 18});

  final double fontSize;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        CustomPaint(
          size: const Size(24, 18),
          painter: _PulseWavePainter(),
        ),
        const SizedBox(width: 8),
        Text(
          'PULSE',
          style: TextStyle(
            fontSize: fontSize,
            fontWeight: FontWeight.w800,
            letterSpacing: 3.4,
            color: Colors.white,
          ),
        ),
      ],
    );
  }
}

class _PulseWavePainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..shader = const LinearGradient(
        colors: [PulseColors.pink, PulseColors.orange],
      ).createShader(Rect.fromLTWH(0, 0, size.width, size.height))
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.3
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    final path = Path()
      ..moveTo(0, size.height * 0.56)
      ..lineTo(size.width * 0.24, size.height * 0.56)
      ..lineTo(size.width * 0.36, size.height * 0.14)
      ..lineTo(size.width * 0.54, size.height * 0.90)
      ..lineTo(size.width * 0.68, size.height * 0.34)
      ..lineTo(size.width * 0.80, size.height * 0.56)
      ..lineTo(size.width, size.height * 0.56);

    canvas.drawPath(path, paint);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

class PulseAiCoachButton extends StatelessWidget {
  const PulseAiCoachButton({super.key, required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          gradient: PulseColors.primaryGradient,
          borderRadius: BorderRadius.circular(18),
          boxShadow: [
            BoxShadow(
              color: PulseColors.pink.withOpacity(0.28),
              blurRadius: 16,
              offset: const Offset(0, 6),
            ),
          ],
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'AI Coach',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: Colors.white,
                    height: 1.1,
                  ),
                ),
                const SizedBox(height: 3),
                Row(
                  children: [
                    CustomPaint(
                      size: const Size(12, 9),
                      painter: _MiniPulsePainter(),
                    ),
                    const SizedBox(width: 4),
                    const Text(
                      'Active',
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w600,
                        color: Colors.white,
                      ),
                    ),
                  ],
                ),
              ],
            ),
            const SizedBox(width: 10),
            Container(
              width: 34,
              height: 32,
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(11),
              ),
              child: CustomPaint(
                painter: _AiRobotHeadPainter(),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MiniPulsePainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()
      ..color = Colors.white.withOpacity(0.95)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.4
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    final path = Path()
      ..moveTo(0, size.height * 0.6)
      ..lineTo(size.width * 0.28, size.height * 0.6)
      ..lineTo(size.width * 0.45, size.height * 0.15)
      ..lineTo(size.width * 0.65, size.height * 0.9)
      ..lineTo(size.width * 0.82, size.height * 0.4)
      ..lineTo(size.width, size.height * 0.6);
    canvas.drawPath(path, p);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

class _AiRobotHeadPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final cx = size.width / 2;
    final cy = size.height / 2 + 1;
    final headRect = RRect.fromRectAndRadius(
      Rect.fromCenter(center: Offset(cx, cy), width: 22, height: 16),
      const Radius.circular(6),
    );
    canvas.drawRRect(headRect, Paint()..color = const Color(0xFF171721));

    // Ears
    final earPaint = Paint()..color = PulseColors.coral;
    canvas.drawCircle(Offset(cx - 12.5, cy), 2.3, earPaint);
    canvas.drawCircle(Offset(cx + 12.5, cy), 2.3, earPaint);

    // Eyes
    canvas.drawCircle(Offset(cx - 4.2, cy), 2.1, Paint()..color = PulseColors.pink);
    final arcPaint = Paint()
      ..color = PulseColors.orange
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.0
      ..strokeCap = StrokeCap.round;
    canvas.drawArc(
      Rect.fromCenter(center: Offset(cx + 4.3, cy + 1), width: 5, height: 5),
      math.pi * 1.1,
      math.pi * 0.8,
      false,
      arcPaint,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

class PulseActivityRings extends StatelessWidget {
  const PulseActivityRings({
    super.key,
    required this.score,
    required this.maxScore,
    required this.rating,
  });

  final int score;
  final int maxScore;
  final String rating;

  @override
  Widget build(BuildContext context) {
    final outerProgress = (score / maxScore).clamp(0.05, 1.0);
    return SizedBox(
      width: 162,
      height: 162,
      child: Stack(
        alignment: Alignment.center,
        children: [
          CustomPaint(
            size: const Size(162, 162),
            painter: _ConcentricRingsPainter(
              outerProgress: outerProgress,
              innerProgress: (outerProgress * 0.88).clamp(0.05, 1.0),
            ),
          ),
          Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text(
                'Total Score',
                style: TextStyle(fontSize: 9.5, color: PulseColors.textMuted),
              ),
              Text(
                '$score',
                style: const TextStyle(
                  fontSize: 25,
                  fontWeight: FontWeight.w800,
                  color: Colors.white,
                  height: 1.08,
                ),
              ),
              Text(
                'of $maxScore',
                style: const TextStyle(fontSize: 9.5, color: PulseColors.textMuted),
              ),
              const SizedBox(height: 4),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(
                  color: PulseColors.pink.withOpacity(0.16),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: PulseColors.coral.withOpacity(0.45)),
                ),
                child: Text(
                  rating,
                  style: const TextStyle(
                    fontSize: 9,
                    fontWeight: FontWeight.w700,
                    color: PulseColors.peach,
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _ConcentricRingsPainter extends CustomPainter {
  _ConcentricRingsPainter({
    required this.outerProgress,
    required this.innerProgress,
  });

  final double outerProgress;
  final double innerProgress;

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final outerR = size.width * 0.45;
    final innerR = size.width * 0.365;
    const startAngle = -math.pi / 2;

    void drawRing(double radius, double stroke, double progress, List<Color> colors) {
      final trackPaint = Paint()
        ..color = PulseColors.track
        ..style = PaintingStyle.stroke
        ..strokeWidth = stroke;
      canvas.drawCircle(center, radius, trackPaint);

      final rect = Rect.fromCircle(center: center, radius: radius);
      final arcPaint = Paint()
        ..shader = SweepGradient(
          startAngle: startAngle,
          endAngle: startAngle + math.pi * 2,
          colors: colors,
          transform: const GradientRotation(-math.pi / 2),
        ).createShader(rect)
        ..style = PaintingStyle.stroke
        ..strokeWidth = stroke
        ..strokeCap = StrokeCap.round;

      canvas.drawArc(rect, startAngle, math.pi * 2 * progress, false, arcPaint);
    }

    drawRing(outerR, 10.0, outerProgress, [
      PulseColors.pink,
      PulseColors.coral,
      PulseColors.orange,
    ]);
    drawRing(innerR, 8.5, innerProgress, [
      PulseColors.orange,
      PulseColors.pink,
    ]);
  }

  @override
  bool shouldRepaint(covariant _ConcentricRingsPainter oldDelegate) =>
      oldDelegate.outerProgress != outerProgress ||
      oldDelegate.innerProgress != innerProgress;
}

class HeartRateWaveChart extends StatelessWidget {
  const HeartRateWaveChart({super.key});

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      size: const Size(double.infinity, 74),
      painter: _HeartRatePainter(),
    );
  }
}

class _HeartRatePainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final chartRight = size.width - 24;
    const values = [76.0, 72.0, 94.0, 86.0, 122.0, 108.0, 128.0, 102.0, 118.0];
    double toY(double bpm) => size.height - 16 - ((bpm - 50) / 140) * (size.height - 22);

    final gridPaint = Paint()
      ..color = Colors.white.withOpacity(0.06)
      ..strokeWidth = 1;
    final labelPainter = TextPainter(textDirection: TextDirection.ltr);

    for (final bpm in [180, 120, 60]) {
      final y = toY(bpm.toDouble());
      canvas.drawLine(Offset(0, y), Offset(chartRight, y), gridPaint);
      labelPainter.text = TextSpan(
        text: '$bpm',
        style: const TextStyle(color: PulseColors.textMuted, fontSize: 9),
      );
      labelPainter.layout();
      labelPainter.paint(canvas, Offset(chartRight + 4, y - 5));
    }

    final pts = <Offset>[];
    for (int i = 0; i < values.length; i++) {
      final x = (i / (values.length - 1)) * chartRight;
      pts.add(Offset(x, toY(values[i])));
    }

    final linePath = Path()..moveTo(pts.first.dx, pts.first.dy);
    for (int i = 1; i < pts.length; i++) {
      final prev = pts[i - 1];
      final curr = pts[i];
      final midX = (prev.dx + curr.dx) / 2;
      linePath.cubicTo(midX, prev.dy, midX, curr.dy, curr.dx, curr.dy);
    }

    final areaPath = Path.from(linePath)
      ..lineTo(chartRight, size.height - 14)
      ..lineTo(0, size.height - 14)
      ..close();

    final areaPaint = Paint()
      ..shader = LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [
          PulseColors.pink.withOpacity(0.32),
          PulseColors.pink.withOpacity(0.0),
        ],
      ).createShader(Rect.fromLTWH(0, 0, chartRight, size.height));
    canvas.drawPath(areaPath, areaPaint);

    final strokePaint = Paint()
      ..shader = const LinearGradient(
        colors: [PulseColors.pink, PulseColors.orange],
      ).createShader(Rect.fromLTWH(0, 0, chartRight, size.height))
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.4
      ..strokeCap = StrokeCap.round;
    canvas.drawPath(linePath, strokePaint);

    // Highlighted peak point (index 6 = 128 BPM)
    final hi = pts[6];
    canvas.drawCircle(hi, 7, Paint()..color = PulseColors.pink.withOpacity(0.28));
    canvas.drawCircle(hi, 3.8, Paint()..color = PulseColors.surface);
    canvas.drawCircle(
      hi,
      3.8,
      Paint()
        ..color = PulseColors.pink
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2,
    );

    final badgeRect = RRect.fromRectAndRadius(
      Rect.fromCenter(center: Offset(hi.dx, math.max(9, hi.dy - 17)), width: 32, height: 17),
      const Radius.circular(5),
    );
    canvas.drawRRect(badgeRect, Paint()..color = PulseColors.pink);
    labelPainter.text = const TextSpan(
      text: '128',
      style: TextStyle(color: Colors.white, fontSize: 9.5, fontWeight: FontWeight.w700),
    );
    labelPainter.layout();
    labelPainter.paint(
      canvas,
      Offset(hi.dx - labelPainter.width / 2, math.max(9, hi.dy - 17) - labelPainter.height / 2),
    );

    // X-axis times
    const times = ['00:00', '06:00', '12:00', '18:00', '24:00'];
    for (int i = 0; i < times.length; i++) {
      final tx = (i / (times.length - 1)) * (chartRight - 22);
      labelPainter.text = TextSpan(
        text: times[i],
        style: const TextStyle(color: PulseColors.textMuted, fontSize: 8.5),
      );
      labelPainter.layout();
      labelPainter.paint(canvas, Offset(tx, size.height - 10));
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
