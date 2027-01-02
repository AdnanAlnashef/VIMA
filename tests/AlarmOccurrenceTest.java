package me.adnanalnashef.vima.preview;

public class AlarmOccurrenceTest {
    public static void main(String[] args) {
        AlarmOccurrence first = new AlarmOccurrence("a", 100, true, false);
        AlarmOccurrence second = new AlarmOccurrence("b", 100, true, false);
        AlarmOccurrence tomorrow = new AlarmOccurrence("c", 86400100, true, false);
        assert !first.pendingAfterBoot(100);
        assert !first.pendingAfterBoot(101);
        assert tomorrow.pendingAfterBoot(100);
        assert !tomorrow.stop().pendingAfterBoot(100);
        assert new AlarmOccurrence("plain",101,false,false).pendingAfterBoot(100);
        assert !first.due(99);
        assert first.due(100);
        assert !tomorrow.due(100);
        assert !first.matches("b");
        assert first.matches("a");
        AlarmOccurrence later = first.snooze(120, "next");
        assert later.at == 900120;
        assert !later.due(900119);
        assert later.due(900120);
        assert !later.matches("a");
        assert !first.stop().due(Long.MAX_VALUE);
        assert second.due(121);
        assert tomorrow.at == 86400100;
        assert tomorrow.due(86400100);
        assert !first.stop().matches("a");
        assert !new AlarmOccurrence("x",100,true,true).due(101);
        assert AlarmOccurrence.label(true,"Secret",false).equals("Private alarm");
        assert AlarmOccurrence.label(false,"Physics",true).equals("Physics");
        assert AlarmOccurrence.label(false,"الدرس ٣٤",true).equals("الدرس 34");
        assert AlarmOccurrence.label(false,"Read ٠١٢٣٤٥٦٧٨٩",false).equals("Read 0123456789");
        assert AlarmOccurrence.label(false,"۱۲۳ ۴۵",true).equals("123 45");
        java.util.Set<String> exceptions=java.util.Collections.singleton("2031-09-14");
        assert AlarmOccurrence.nextDate("2031-09-07","",exceptions).equals("2031-09-21");
        assert AlarmOccurrence.nextDate("2031-09-09","2031-09-23",exceptions).equals("2031-09-23");
        assert AlarmOccurrence.nextDate("2031-09-09","2031-09-22",exceptions)==null;
        assert AlarmOccurrence.nextDate("2032-02-22","",exceptions).equals("2032-02-29");
        System.out.println("Alarm occurrence tests passed");
    }
}
