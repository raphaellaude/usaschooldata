{% if totals_only %}
{% set totals = '^(UG|PK|KG|G0[1-9]|G1[0-2]|IND|ASIAN|HISP|BLACK|WHITE)$' %}

SELECT
    {% for col, alias in mapping.items() %}
    "{{ col }}" AS {{ alias }},
    {% endfor %}
    CASE column_code
        WHEN 'IND' THEN 'American Indian or Alaska Native'
        WHEN 'ASIAN' THEN 'Asian or Pacific Islander'
        WHEN 'HISP' THEN 'Hispanic/Latino'
        WHEN 'BLACK' THEN 'Black or African American'
        WHEN 'WHITE' THEN 'White'
        ELSE 'All races/ethnicities'
    END AS race_ethnicity,
    CASE
        WHEN column_code IN ('IND', 'ASIAN', 'HISP', 'BLACK', 'WHITE') THEN 'All grades'
        WHEN column_code = 'UG' THEN 'Ungraded'
        WHEN column_code = 'PK' THEN 'Pre-Kindergarten'
        WHEN column_code = 'KG' THEN 'Kindergarten'
        ELSE 'Grade ' || CAST(substr(column_code, 2) AS INTEGER)
    END AS grade,
    'All sexes' AS sex,
    IF(TRY_CAST(student_count AS BIGINT) < 0, NULL, TRY_CAST(student_count AS BIGINT)) AS student_count,
    'Education Unit Total' AS total_indicator,
    IF(TRY_CAST(student_count AS BIGINT) >= 0, 'Reported', 'Not reported') AS dms_flag
FROM (
    UNPIVOT (
        SELECT
            {% for col in mapping %}
            "{{ col }}",
            {% endfor %}
            COLUMNS('{{ totals }}'),
        FROM {{ source }}
    )
    ON COLUMNS('{{ totals }}')
    INTO NAME column_code VALUE student_count
);

{% elif 'student_count' not in mapping.values() %}
{% set leaf = '^(AM|AS|HI|BL|WH|HP|TR)(PK|KG|[0-9]{2}|UG|AE)[MFU]$' %}

SELECT
    {% for col, alias in mapping.items() %}
    "{{ col }}" AS {{ alias }},
    {% endfor %}
    CASE
        WHEN substr(column_code, 1, 2) = 'AS' THEN {{ "'Asian or Pacific Islander'" if asian_includes_pacific_islander else "'Asian'" }}
        WHEN substr(column_code, 1, 2) = 'HP' THEN 'Native Hawaiian or Other Pacific Islander'
        WHEN substr(column_code, 1, 2) = 'AM' THEN 'American Indian or Alaska Native'
        WHEN substr(column_code, 1, 2) = 'TR' THEN 'Two or more races'
        WHEN substr(column_code, 1, 2) = 'BL' THEN 'Black or African American'
        WHEN substr(column_code, 1, 2) = 'HI' THEN 'Hispanic/Latino'
        WHEN substr(column_code, 1, 2) = 'WH' THEN 'White'
        ELSE 'No Category Codes'
    END AS race_ethnicity,
    CASE
        WHEN substr(column_code, 3, 2) = 'PK' THEN 'Pre-Kindergarten'
        WHEN substr(column_code, 3, 2) = 'KG' THEN 'Kindergarten'
        WHEN substr(column_code, 3, 2) = '01' THEN 'Grade 1'
        WHEN substr(column_code, 3, 2) = '02' THEN 'Grade 2'
        WHEN substr(column_code, 3, 2) = '03' THEN 'Grade 3'
        WHEN substr(column_code, 3, 2) = '04' THEN 'Grade 4'
        WHEN substr(column_code, 3, 2) = '05' THEN 'Grade 5'
        WHEN substr(column_code, 3, 2) = '06' THEN 'Grade 6'
        WHEN substr(column_code, 3, 2) = '07' THEN 'Grade 7'
        WHEN substr(column_code, 3, 2) = '08' THEN 'Grade 8'
        WHEN substr(column_code, 3, 2) = '09' THEN 'Grade 9'
        WHEN substr(column_code, 3, 2) = '10' THEN 'Grade 10'
        WHEN substr(column_code, 3, 2) = '11' THEN 'Grade 11'
        WHEN substr(column_code, 3, 2) = '12' THEN 'Grade 12'
        WHEN substr(column_code, 3, 2) = '13' THEN 'Grade 13'
        WHEN substr(column_code, 3, 2) = 'UG' THEN 'Ungraded'
        WHEN substr(column_code, 3, 2) = 'AE' THEN 'Adult Education'
        WHEN substr(column_code, 3, 2) = 'AL' THEN 'No Category Codes' -- All students.
        ELSE 'No Category Codes'
    END AS grade,
    CASE
        WHEN substr(column_code, 5, 1) = 'F' THEN 'Female'
        WHEN substr(column_code, 5, 1) = 'M' THEN 'Male'
        WHEN substr(column_code, 5, 1) = 'U' THEN 'Not reported'
        ELSE 'No Category Codes'
    END AS sex,
    IF(TRY_CAST(student_count AS BIGINT) < 0, NULL, TRY_CAST(student_count AS BIGINT)) AS student_count,
    'Education Unit Total' AS total_indicator,
    IF(TRY_CAST(student_count AS BIGINT) >= 0, 'Reported', 'Not reported') AS dms_flag
FROM (
    UNPIVOT (
        SELECT
            {% for col in mapping %}
            "{{ col }}",
            {% endfor %}
            COLUMNS('{{ leaf }}'),
        FROM {{ source }}
    )
    ON COLUMNS('{{ leaf }}')
    INTO NAME column_code VALUE student_count
);

{% else %}

SELECT
    {% for col, alias in mapping.items() %}
    "{{ col }}" AS {{ alias }},
    {% endfor %}
FROM
    {{ source }};

{% endif %}
