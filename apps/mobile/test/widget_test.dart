import 'package:flutter_test/flutter_test.dart';
import 'package:gymapp_mobile/main.dart';

void main() {
  testWidgets('GymApp renders login screen', (WidgetTester tester) async {
    await tester.pumpWidget(const GymApp());

    expect(find.text('GymApp'), findsOneWidget);
    expect(find.text('Sign In'), findsOneWidget);
  });
}
