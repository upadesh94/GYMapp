import 'package:flutter/material.dart';
import '../../core/api_client.dart';
import '../../core/pulse_theme.dart';
import '../../core/pulse_widgets.dart';

class PulseHomeScreen extends StatefulWidget {
  const PulseHomeScreen({
    super.key,
    required this.api,
    required this.onSeeAllWorkouts,
    required this.onOpenQuickPass,
    required this.onOpenProfile,
  });

  final GymApiClient api;
  final VoidCallback onSeeAllWorkouts;
  final VoidCallback onOpenQuickPass;
  final VoidCallback onOpenProfile;

  @override
  State<PulseHomeScreen> createState() => _PulseHomeScreenState();
}

class _PulseHomeScreenState extends State<PulseHomeScreen> {
  List<dynamic> _classes = [];
  bool _weeklyMode = false;
  String? _statusMsg;

  static const _fallbackWorkouts = [
    (
      title: 'Upper Body Strength',
      subtitle: '45 min · Intermediate',
      time: '9:00 AM',
      image: 'assets/images/workout-strength.jpg',
      icon: Icons.fitness_center_rounded,
      color: PulseColors.pink,
    ),
    (
      title: 'HIIT Cardio Blast',
      subtitle: '30 min · High Intensity',
      time: '12:30 PM',
      image: 'assets/images/workout-hiit.jpg',
      icon: Icons.timer_outlined,
      color: PulseColors.orange,
    ),
    (
      title: 'Yoga Flow',
      subtitle: '20 min · Flexibility',
      time: '6:00 PM',
      image: 'assets/images/workout-yoga.jpg',
      icon: Icons.self_improvement_rounded,
      color: PulseColors.magenta,
    ),
  ];

  @override
  void initState() {
    super.initState();
    _loadClasses();
  }

  Future<void> _loadClasses() async {
    try {
      final locs = await widget.api.getLocations();
      if (locs.isEmpty) return;
      final cls = await widget.api.getLocationClasses(locs.first['id'] as String);
      if (mounted) {
        setState(() => _classes = cls);
      }
    } catch (_) {
      // Keep dashboard telemetry crisp even if offline
    }
  }

  String _greetingName() {
    final email = widget.api.session?.email ?? 'alex@ironpeak.fit';
    final raw = email.split('@').first;
    final clean = raw.replaceAll(RegExp(r'[._-]+'), ' ').trim();
    if (clean.isEmpty) return 'Alex';
    return clean[0].toUpperCase() + clean.substring(1);
  }

  void _showAiCoachSheet() {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: PulseColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Row(
              children: [
                Icon(Icons.auto_awesome, color: PulseColors.pink),
                SizedBox(width: 8),
                Text(
                  'PULSE AI Coach · Active',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                ),
              ],
            ),
            const SizedBox(height: 12),
            const Text(
              'Daily readiness is 845/1,000 (Excellent). Heart rate sits smoothly in Zone 3 Cardio (128 BPM). Next ideal block: Mobility & Recovery Flow or HIIT Cardio Blast.',
              style: TextStyle(color: Colors.white70, height: 1.45),
            ),
            const SizedBox(height: 20),
            ElevatedButton(
              onPressed: () {
                Navigator.pop(ctx);
                widget.onSeeAllWorkouts();
              },
              style: ElevatedButton.styleFrom(
                backgroundColor: PulseColors.pink,
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
              ),
              child: const Text('Explore Today\'s Workouts'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _bookOrExplore(int index) async {
    if (index < _classes.length) {
      final cls = _classes[index] as Map<String, dynamic>;
      try {
        final res = await widget.api.bookClass(cls['id'] as String);
        if (!mounted) return;
        setState(() {
          _statusMsg = 'Booked "${cls['title']}" (${res['status']})!';
        });
        await _loadClasses();
        return;
      } catch (e) {
        if (!mounted) return;
        setState(() {
          _statusMsg = e.toString().replaceFirst('Exception: ', '');
        });
        return;
      }
    }
    widget.onSeeAllWorkouts();
  }

  @override
  Widget build(BuildContext context) {
    final score = _weeklyMode ? 918 : 845;
    final calories = _weeklyMode ? '4,890' : '632';
    final caloriesGoal = _weeklyMode ? '/ 5,600 kcal' : '/ 800 kcal';
    final steps = _weeklyMode ? '74,310' : '12,456';
    final stepsGoal = _weeklyMode ? '/ 70,000' : '/ 10,000';
    final activeMin = _weeklyMode ? '415' : '78';
    final activeGoal = _weeklyMode ? '/ 360 min' : '/ 60 min';

    return SafeArea(
      bottom: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(18, 12, 18, 110),
        children: [
          // Top Header: PULSE + Athlete Avatar
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const PulseLogoMark(),
              GestureDetector(
                onTap: widget.onOpenProfile,
                child: Stack(
                  clipBehavior: Clip.none,
                  children: [
                    ClipOval(
                      child: Image.asset(
                        'assets/images/athlete-avatar.jpg',
                        width: 40,
                        height: 40,
                        fit: BoxFit.cover,
                        errorBuilder: (_, __, ___) => const CircleAvatar(
                          radius: 20,
                          backgroundColor: PulseColors.surfaceAlt,
                          child: Icon(Icons.person, color: Colors.white),
                        ),
                      ),
                    ),
                    Positioned(
                      right: -1,
                      top: -1,
                      child: Container(
                        width: 11,
                        height: 11,
                        decoration: BoxDecoration(
                          color: PulseColors.pink,
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: PulseColors.background,
                            width: 2,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),

          // Greeting + AI Coach Badge
          Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Good morning,',
                      style: TextStyle(
                        fontSize: 13.5,
                        color: PulseColors.textMuted,
                      ),
                    ),
                    Text(
                      '${_greetingName()} 👋',
                      style: const TextStyle(
                        fontSize: 27,
                        fontWeight: FontWeight.w800,
                        color: Colors.white,
                        height: 1.15,
                      ),
                    ),
                    const SizedBox(height: 3),
                    const Text(
                      'Ready to crush your goals today?',
                      style: TextStyle(
                        fontSize: 11.5,
                        color: PulseColors.textMuted,
                      ),
                    ),
                  ],
                ),
              ),
              PulseAiCoachButton(onTap: _showAiCoachSheet),
            ],
          ),

          if (_statusMsg != null) ...[
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: PulseColors.pink.withOpacity(0.14),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: PulseColors.pink.withOpacity(0.35)),
              ),
              child: Text(
                _statusMsg!,
                style: const TextStyle(color: PulseColors.peach, fontSize: 12),
              ),
            ),
          ],

          const SizedBox(height: 16),

          // Daily Activity Ring Card + 3 Stacked Telemetry Cards
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(
                  flex: 11,
                  child: Container(
                    padding: const EdgeInsets.all(14),
                    decoration: pulseCardDecoration(),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text(
                              'Daily Activity',
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w700,
                                color: Colors.white,
                              ),
                            ),
                            GestureDetector(
                              onTap: () => setState(() => _weeklyMode = !_weeklyMode),
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 9,
                                  vertical: 4,
                                ),
                                decoration: BoxDecoration(
                                  color: PulseColors.surfaceAlt,
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                child: Text(
                                  _weeklyMode ? 'Week ▾' : 'Today ▾',
                                  style: const TextStyle(
                                    fontSize: 10.5,
                                    color: Colors.white70,
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        PulseActivityRings(
                          score: score,
                          maxScore: 1000,
                          rating: _weeklyMode ? 'Peak ⚡' : 'Excellent ⚡',
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  flex: 9,
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      _MetricMiniCard(
                        title: 'Calories',
                        value: calories,
                        goal: caloriesGoal,
                        icon: Icons.local_fire_department_rounded,
                        color: PulseColors.pink,
                        onTap: widget.onOpenQuickPass,
                      ),
                      const SizedBox(height: 8),
                      _MetricMiniCard(
                        title: 'Steps',
                        value: steps,
                        goal: stepsGoal,
                        icon: Icons.directions_walk_rounded,
                        color: PulseColors.orange,
                        onTap: widget.onSeeAllWorkouts,
                      ),
                      const SizedBox(height: 8),
                      _MetricMiniCard(
                        title: 'Active Min',
                        value: activeMin,
                        goal: activeGoal,
                        icon: Icons.access_time_rounded,
                        color: PulseColors.peach,
                        onTap: widget.onSeeAllWorkouts,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 12),

          // Live Heart Rate Curve Card
          Container(
            padding: const EdgeInsets.all(15),
            decoration: pulseCardDecoration(),
            child: Column(
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Row(
                      children: [
                        Icon(
                          Icons.favorite,
                          size: 16,
                          color: PulseColors.pink.withOpacity(0.95),
                        ),
                        const SizedBox(width: 6),
                        const Text(
                          'Heart Rate',
                          style: TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w700,
                            color: Colors.white,
                          ),
                        ),
                      ],
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                      decoration: BoxDecoration(
                        color: PulseColors.pink.withOpacity(0.16),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Row(
                        children: [
                          CircleAvatar(radius: 3, backgroundColor: PulseColors.pink),
                          SizedBox(width: 5),
                          Text(
                            'Live',
                            style: TextStyle(
                              fontSize: 10.5,
                              color: PulseColors.pink,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                const Row(
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.baseline,
                          textBaseline: TextBaseline.alphabetic,
                          children: [
                            Text(
                              '128',
                              style: TextStyle(
                                fontSize: 28,
                                fontWeight: FontWeight.w800,
                                color: Colors.white,
                              ),
                            ),
                            SizedBox(width: 4),
                            Text(
                              'BPM',
                              style: TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w700,
                                color: PulseColors.pink,
                              ),
                            ),
                          ],
                        ),
                        SizedBox(height: 2),
                        Text(
                          'Zone 3 · Cardio',
                          style: TextStyle(
                            fontSize: 10.5,
                            color: PulseColors.textMuted,
                          ),
                        ),
                      ],
                    ),
                    SizedBox(width: 12),
                    Expanded(child: HeartRateWaveChart()),
                  ],
                ),
              ],
            ),
          ),

          const SizedBox(height: 16),

          // Today's Workouts Header
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                "Today's Workouts",
                style: TextStyle(
                  fontSize: 15.5,
                  fontWeight: FontWeight.w700,
                  color: Colors.white,
                ),
              ),
              GestureDetector(
                onTap: widget.onSeeAllWorkouts,
                child: const Text(
                  'See All',
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                    color: PulseColors.pink,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),

          // 3 Horizontal Workout / Class Cards
          ...List.generate(_fallbackWorkouts.length, (i) {
            final preset = _fallbackWorkouts[i];
            final live = i < _classes.length
                ? _classes[i] as Map<String, dynamic>
                : null;
            final title =
                live != null ? (live['title'] as String) : preset.title;
            final subtitle = live != null
                ? '${live['available_spots']}/${live['max_capacity']} spots · ${live['session_type']}'
                : preset.subtitle;

            return Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: GestureDetector(
                onTap: () => _bookOrExplore(i),
                child: Container(
                  padding: const EdgeInsets.all(8),
                  decoration: pulseCardDecoration(radius: 18),
                  child: Row(
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(12),
                        child: Image.asset(
                          preset.image,
                          width: 78,
                          height: 52,
                          fit: BoxFit.cover,
                          errorBuilder: (_, __, ___) => Container(
                            width: 78,
                            height: 52,
                            color: PulseColors.surfaceAlt,
                            child: Icon(preset.icon, color: preset.color),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Container(
                        width: 32,
                        height: 32,
                        decoration: BoxDecoration(
                          color: preset.color.withOpacity(0.15),
                          shape: BoxShape.circle,
                        ),
                        child: Icon(preset.icon, size: 17, color: preset.color),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              title,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w700,
                                color: Colors.white,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              subtitle,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 11,
                                color: PulseColors.textMuted,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 6),
                      Text(
                        preset.time,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: preset.color,
                        ),
                      ),
                      const Icon(
                        Icons.chevron_right_rounded,
                        size: 18,
                        color: PulseColors.textMuted,
                      ),
                    ],
                  ),
                ),
              ),
            );
          }),
        ],
      ),
    );
  }
}

class _MetricMiniCard extends StatelessWidget {
  const _MetricMiniCard({
    required this.title,
    required this.value,
    required this.goal,
    required this.icon,
    required this.color,
    required this.onTap,
  });

  final String title;
  final String value;
  final String goal;
  final IconData icon;
  final Color color;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
        decoration: pulseCardDecoration(radius: 18),
        child: Row(
          children: [
            Container(
              width: 30,
              height: 30,
              decoration: BoxDecoration(
                color: color.withOpacity(0.15),
                shape: BoxShape.circle,
              ),
              child: Icon(icon, size: 16, color: color),
            ),
            const SizedBox(width: 9),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      fontSize: 10.5,
                      color: PulseColors.textMuted,
                    ),
                  ),
                  Text(
                    value,
                    style: TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      color: color,
                      height: 1.15,
                    ),
                  ),
                  Text(
                    goal,
                    style: const TextStyle(
                      fontSize: 9.5,
                      color: PulseColors.textMuted,
                    ),
                  ),
                ],
              ),
            ),
            const Icon(
              Icons.chevron_right_rounded,
              size: 16,
              color: PulseColors.textMuted,
            ),
          ],
        ),
      ),
    );
  }
}
