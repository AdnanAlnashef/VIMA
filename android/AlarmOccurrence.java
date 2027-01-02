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
    static String label(boolean hidden,String goal,boolean ar){
        return hidden?(ar?"منبّه خاص":"Private alarm"):goal;
    }
}
