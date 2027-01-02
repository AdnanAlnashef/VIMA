package me.adnanalnashef.vima.preview;

// One occurrence, never the rule that generated the following days.
final class AlarmOccurrence {
    final String token;
    final long at;
    final boolean enabled, stopped;

    AlarmOccurrence(String token,long at,boolean enabled,boolean stopped) {
        this.token=token;
        this.at=at;
        this.enabled=enabled;
        this.stopped=stopped;
    }
    // Applies to regular notifications as well as audible occurrences.
    boolean pendingAfterBoot(long now){return !stopped && at>now;}
    boolean due(long now){return enabled && !stopped && at<=now;}
    boolean matches(String actionToken){return enabled && !stopped && token.equals(actionToken);}
    AlarmOccurrence snooze(long now,String nextToken){
        return new AlarmOccurrence(nextToken,now+15*60_000L,enabled,false);
    }
    AlarmOccurrence stop(){return new AlarmOccurrence(token,at,enabled,true);}
    static String nextDate(String date,String until,java.util.Set<String> except){
        java.time.LocalDate next=java.time.LocalDate.parse(date);
        do{
            next=next.plusWeeks(1);
            if(next.getYear()>9999 || (!until.isEmpty() && next.toString().compareTo(until)>0))return null;
        }while(except.contains(next.minusDays(next.getDayOfWeek().getValue()%7).toString()));
        return next.toString();
    }
    // Also cover plans persisted by older builds and the system time format.
    static String latinDigits(String value){
        StringBuilder text=new StringBuilder(value);
        for(int i=0;i<text.length();i++){
            char ch=text.charAt(i);
            if((ch>='\u0660' && ch<='\u0669') || (ch>='\u06f0' && ch<='\u06f9'))
                text.setCharAt(i,(char)('0'+(ch&15)));
        }
        return text.toString();
    }
    static String label(boolean hidden,String goal,boolean ar){
        return hidden?(ar?"منبّه خاص":"Private alarm"):latinDigits(goal);
    }
}
