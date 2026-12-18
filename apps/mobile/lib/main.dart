import 'package:flutter/material.dart';
import 'core/api_client.dart';
import 'core/pulse_theme.dart';
import 'features/auth/login_screen.dart';
import 'features/home/pulse_home_screen.dart';
import 'features/membership/membership_screen.dart';
import 'features/pass/pass_screen.dart';
import 'features/schedule/schedule_screen.dart';

void main() {
  runApp(const GymApp());
}

class GymApp extends StatefulWidget {
  const GymApp({super.key});

  @override
  State<GymApp> createState() => _GymAppState();
}

class _GymAppState extends State<GymApp> {
  final _api = GymApiClient();
  int _tabIndex = 0;

  @override
  Widget build(BuildContext context) {
    final session = _api.session;

    return MaterialApp(
      title: 'PULSE by GymApp',
      debugShowCheckedModeBanner: false,
      theme: buildPulseTheme(),
      home: session == null
          ? LoginScreen(
              api: _api,
              onSignedIn: () => setState(() => _tabIndex = 0),
            )
          : Scaffold(
              extendBody: true,
              body: IndexedStack(
                index: _tabIndex,
                children: [
                  PulseHomeScreen(
                    api: _api,
                    onSeeAllWorkouts: () => setState(() => _tabIndex = 1),
                    onOpenQuickPass: () => setState(() => _tabIndex = 2),
                    onOpenProfile: () => setState(() => _tabIndex = 3),
                  ),
                  ScheduleScreen(api: _api),
                  PassScreen(api: _api),
                  MembershipScreen(
                    api: _api,
                    onSignOut: () => setState(() => _api.session = null),
                  ),
                ],
              ),
              floatingActionButtonLocation:
                  FloatingActionButtonLocation.centerDocked,
              floatingActionButton: Container(
                width: 58,
                height: 58,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: PulseColors.primaryGradient,
                  boxShadow: [
                    BoxShadow(
                      color: PulseColors.pink.withOpacity(0.45),
                      blurRadius: 18,
                      offset: const Offset(0, 6),
                    ),
                  ],
                ),
                child: FloatingActionButton(
                  elevation: 0,
                  backgroundColor: Colors.transparent,
                  onPressed: () => setState(() => _tabIndex = 2),
                  shape: const CircleBorder(),
                  child: const Icon(Icons.add, size: 30, color: Colors.white),
                ),
              ),
              bottomNavigationBar: BottomAppBar(
                color: const Color(0xFF14151C),
                height: 68,
                padding: EdgeInsets.zero,
                shape: const CircularNotchedRectangle(),
                notchMargin: 8,
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceAround,
                  children: [
                    _NavTabItem(
                      icon: Icons.home_rounded,
                      label: 'Home',
                      selected: _tabIndex == 0,
                      onTap: () => setState(() => _tabIndex = 0),
                    ),
                    _NavTabItem(
                      icon: Icons.fitness_center_rounded,
                      label: 'Workouts',
                      selected: _tabIndex == 1,
                      onTap: () => setState(() => _tabIndex = 1),
                    ),
                    const SizedBox(width: 56),
                    _NavTabItem(
                      icon: Icons.bar_chart_rounded,
                      label: 'Progress',
                      selected: _tabIndex == 2,
                      onTap: () => setState(() => _tabIndex = 2),
                    ),
                    _NavTabItem(
                      icon: Icons.person_rounded,
                      label: 'Profile',
                      selected: _tabIndex == 3,
                      onTap: () => setState(() => _tabIndex = 3),
                    ),
                  ],
                ),
              ),
            ),
    );
  }
}

class _NavTabItem extends StatelessWidget {
  const _NavTabItem({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final color = selected ? PulseColors.pink : PulseColors.textMuted;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 22, color: color),
            const SizedBox(height: 3),
            Text(
              label,
              style: TextStyle(
                fontSize: 10.5,
                fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                color: color,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
