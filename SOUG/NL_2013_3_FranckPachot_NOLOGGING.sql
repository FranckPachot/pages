
alter session set "_in_memory_undo" =false;
alter session set temp_undo_enabled =false;


set pagesize 0 feedback off linesize 1000 trimspool on verify off 

define names="'redo size','redo entries','undo change vector size','db block changes'"

with stats as (
  select rownum n,stat_id,name from (select stat_id,name from v$statname where name in (&names) order by stat_id)
)
select 'define LAG'||stat_id||'=0' from stats
union all
select 'column "CUR'||stat_id||'" new_value '||'LAG'||stat_id||' noprint' from stats
union all
select 'column "DIF'||stat_id||'" heading '''||name||''' format 999G999G999G999' from stats
.
spool _mystat_init.sql
/
spool off

with stats as (
  select rownum n,stat_id,name from (select stat_id,name from v$statname where name in (&names) order by stat_id)
)
select 'set termout off verify off' from dual
union all
select 'select ' from dual
union all
select '   '||decode(n,1,' ',',')||'"CUR'||stat_id||'" - '||'&'||'LAG'||stat_id||' "DIF'||stat_id||'"' from stats
union all
select '   '||',nvl("CUR'||stat_id||'",0) "CUR'||stat_id||'"' from stats
union all
--select ','''||'&'||'1'' comments' from dual
--union all
select q'[from (select stat_id,value from v$mystat join v$statname using(statistic#) where name in (&names)) pivot (avg(value)for stat_id in (]' from dual
union all
select '   '||decode(n,1,' ',',')||stat_id||' as "CUR'||stat_id||'"' from stats
union all
select '))' from dual
union all
select '.' from dual
union all
select 'set termout on' from dual
union all
select '/' from dual
.
spool _mystat_diff.sql 
/
spool off

-- testcase starts here

spool redosize.txt

set pagesize 1000 feedback on linesize 1000 trimspool on verify on echo off define on

@ _mystat_init.sql 

set echo on

drop table TEST_TABLE;
create table TEST_TABLE ( a varchar2(24), b varchar2(24)  , c varchar2(24) , d varchar2(24) );
@ _mystat_diff.sql

insert into TEST_TABLE select x,x,x,x from (select rpad(rownum,24,'x') x from dual connect by level <= 10000);
commit;
@ _mystat_diff.sql

exec dbms_stats.gather_table_stats(user,'TEST_TABLE',estimate_percent=>100);
select table_name,blocks,num_rows,avg_row_len from user_tables where table_name='TEST_TABLE';
@ _mystat_diff.sql

delete from TEST_TABLE;
commit;
@ _mystat_diff.sql

insert /*+ append */ into TEST_TABLE select x,x,x,x from (select rpad(rownum,24,'x') x from dual connect by level <= 10000);
commit;
@ _mystat_diff.sql

alter table TEST_TABLE nologging;
@ _mystat_diff.sql

insert /*+ append */ into TEST_TABLE select x,x,x,x from (select rpad(rownum,24,'x') x from dual connect by level <= 10000);
commit;
@ _mystat_diff.sql

insert /*+ append nologging */ into TEST_TABLE select x,x,x,x from (select rpad(rownum,24,'x') x from dual connect by level <= 10000);
commit;
@ _mystat_diff.sql

insert /*+ nologging append */ into TEST_TABLE select x,x,x,x from (select rpad(rownum,24,'x') x from dual connect by level <= 10000);
commit;
@ _mystat_diff.sql

truncate table TEST_TABLE ;
@ _mystat_diff.sql

alter table TEST_TABLE nologging;
create index TEST_I1 on TEST_TABLE(a);
create index TEST_I2 on TEST_TABLE(b);
create index TEST_I3 on TEST_TABLE(c);
create index TEST_I4 on TEST_TABLE(d);
@ _mystat_diff.sql

insert into TEST_TABLE select x,x,x,x from (select rpad(rownum,24,'x') x from dual connect by level <= 10000);
commit;
@ _mystat_diff.sql

delete from TEST_TABLE;
commit;
@ _mystat_diff.sql

truncate table TEST_TABLE ;
@ _mystat_diff.sql

insert /*+ append */ into TEST_TABLE select x,x,x,x from (select rpad(rownum,24,'x') x from dual connect by level <= 10000);
commit;
@ _mystat_diff.sql

update TEST_TABLE set a=upper(a),b=upper(b),c=upper(c),d=upper(d);
commit;
@ _mystat_diff.sql

update TEST_TABLE set a=upper(a),b=upper(b),c=upper(c),d=upper(d);
commit;
@ _mystat_diff.sql

truncate table TEST_TABLE;
alter table TEST_TABLE nologging;
alter index TEST_I1 nologging;
alter index TEST_I2 nologging;
alter index TEST_I3 nologging;
alter index TEST_I4 nologging;
@ _mystat_diff.sql

insert /*+ append */ into TEST_TABLE select x,x,x,x from (select rpad(rownum,24,'x') x from dual connect by level <= 10000);
commit;
@ _mystat_diff.sql


truncate table TEST_TABLE ;
@ _mystat_diff.sql

begin
 for r in (select rpad(rownum,24,'x') x from dual connect by level <= 10000)
 loop
  insert into TEST_TABLE values(r.x,r.x,r.x,r.x);
 end loop;
 commit;
end;
/
@ _mystat_diff.sql

truncate table TEST_TABLE ;
@ _mystat_diff.sql

begin
 for r in (select rpad(rownum,24,'x') x from dual connect by level <= 10000)
 loop
  insert into TEST_TABLE values(r.x,r.x,r.x,r.x);
  commit;
 end loop;
end;
/
@ _mystat_diff.sql


update TEST_TABLE set a=upper(a),b=upper(b),c=upper(c),d=upper(d);
@ _mystat_diff.sql
rollback;
@ _mystat_diff.sql


drop table TEST_TABLE;
create global temporary table TEST_TABLE ( a varchar2(24), b varchar2(24)  , c varchar2(24) , d varchar2(24) ) on commit preserve rows;
create index TEST_I1 on TEST_TABLE(a);
create index TEST_I2 on TEST_TABLE(b);
create index TEST_I3 on TEST_TABLE(c);
create index TEST_I4 on TEST_TABLE(d);
@ _mystat_diff.sql

insert into TEST_TABLE select x,x,x,x from (select rpad(rownum,24,'x') x from dual connect by level <= 10000);
commit;
@ _mystat_diff.sql

truncate table TEST_TABLE ;
@ _mystat_diff.sql

insert /*+ append */ into TEST_TABLE select x,x,x,x from (select rpad(rownum,24,'x') x from dual connect by level <= 10000);
commit;
@ _mystat_diff.sql

update TEST_TABLE set a=upper(a),b=upper(b),c=upper(c),d=upper(d);
commit;
@ _mystat_diff.sql

delete from TEST_TABLE;
commit;
@ _mystat_diff.sql


create table TEST_TABLE_PERM nologging as select * from TEST_TABLE;
create index TEST_PERM_I1 on TEST_TABLE_PERM(a) nologging;
create index TEST_PERM_I2 on TEST_TABLE_PERM(b) nologging;
create index TEST_PERM_I3 on TEST_TABLE_PERM(c) nologging;
create index TEST_PERM_I4 on TEST_TABLE_PERM(d) nologging;
@ _mystat_diff.sql

truncate table TEST_TABLE;
drop table TEST_TABLE;
drop table TEST_TABLE_PERM;

spool off

exit

